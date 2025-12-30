import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { videoBase64, roomConfig, inspectionId } = await req.json();
    
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiApiKey) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    console.log('Analyzing video for room config:', roomConfig);

    // Extract base64 data (remove data:video/webm;base64, prefix)
    const base64Data = videoBase64.split(',')[1];
    
    // Check video size (base64 is ~33% larger than original)
    const videoSizeInBytes = (base64Data.length * 3) / 4;
    const videoSizeInMB = videoSizeInBytes / (1024 * 1024);
    console.log(`Video size: ${videoSizeInMB.toFixed(2)} MB`);
    
    if (videoSizeInMB > 15) {
      throw new Error(`Video too large (${videoSizeInMB.toFixed(2)} MB). Please record a shorter video (max 2 minutes).`);
    }

    // Generate comprehensive checklist based on room configuration
    const checklist = generateComprehensiveChecklist(roomConfig);

    // Build analysis prompt
    const prompt = buildComprehensivePrompt(roomConfig, checklist);
    
    console.log('Sending video to Gemini for analysis...');
    
    // Analyze video with Gemini 2.0 Flash
    const analysisResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { 
                inlineData: { 
                  mimeType: 'video/webm', 
                  data: base64Data
                } 
              }
            ]
          }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 3500,
            responseMimeType: 'application/json',
          }
        })
      }
    );
    
    console.log('Gemini response status:', analysisResponse.status);
    
    if (!analysisResponse.ok) {
      const errorText = await analysisResponse.text();
      console.error('Gemini API error:', errorText);
      throw new Error(`Gemini API error (${analysisResponse.status}): ${errorText}`);
    }

    const analysisData = await analysisResponse.json();
    console.log('Gemini response received');
    
    if (analysisData.error) {
      console.error('Gemini error:', analysisData.error);
      throw new Error(`Gemini error: ${analysisData.error.message || 'Unknown error'}`);
    }
    
    const responseText = analysisData.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!responseText) {
      console.error('No response text from Gemini:', JSON.stringify(analysisData));
      throw new Error('No response from Gemini AI. Please try again.');
    }

    console.log('Response text length:', responseText.length);

    let analysisResult;
    try {
      analysisResult = JSON.parse(responseText);
    } catch (e) {
      console.log('Direct parse failed, trying to extract JSON...');
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        console.error('No JSON found in response:', responseText.substring(0, 500));
        throw new Error('Invalid response format from Gemini. Please try recording the video again.');
      }
      analysisResult = JSON.parse(jsonMatch[0]);
    }

    console.log('Analysis parsed successfully');

    const enforcedAnalysis = enforceChecklistRules(analysisResult, checklist, roomConfig);
    const qualityScore = calculateQualityScore(enforcedAnalysis, checklist);

    console.log('Quality score calculated:', qualityScore);

    return new Response(
      JSON.stringify({ 
        success: true, 
        analysis: enforcedAnalysis,
        qualityScore,
        checklist 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in analyze-room-video:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error occurred during video analysis',
        details: error instanceof Error ? error.stack : undefined
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

function generateComprehensiveChecklist(config: any) {
  const { capacity, hasAc, hostelType, sharing, numericSharing } = config;

  // Derive sharing count robustly, always prioritizing inspector-selected config:
  // 1) Use explicit numericSharing when provided (from inspector configuration)
  // 2) Fall back to numeric capacity
  // 3) Otherwise, try to parse the leading number from room_type string like "2_sharing_ac"
  // 4) Fallback to 2 if nothing else works
  let sharingCount =
    typeof numericSharing === 'number' && numericSharing > 0
      ? numericSharing
      : typeof capacity === 'number' && capacity > 0
        ? capacity
        : 0;

  if (!sharingCount && typeof sharing === 'string') {
    const match = sharing.match(/^(\d+)/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        sharingCount = parsed;
      }
    }
  }

  if (!sharingCount) {
    sharingCount = 2;
  }

  const checklist: any = {
    bedroom_furniture: {
      beds: { expected: sharingCount, critical: true, per_student: true },
      study_tables: { expected: sharingCount, critical: true, per_student: true },
      study_chairs: { expected: sharingCount, critical: true, per_student: true },
      wardrobes: { expected: sharingCount, critical: true, per_student: true },
      mattresses: { expected: sharingCount, critical: true, per_student: true },
    },
    cooling_system: hasAc 
      ? { 
          ac_unit: { expected: 1, priority: 'high', check_cooling: true },
          ceiling_fan: { expected: 0, priority: 'optional' }
        }
      : { 
          ceiling_fan: { expected: 1, critical: true, check_wobble: true, check_speeds: true }
        },
    bathroom_fixtures: {
      toilet: { expected: 1, critical: true, check_flush: true },
      washbasin: { expected: 1, priority: 'high', check_water: true },
      shower: { expected: 1, priority: 'high', check_water: true },
      mirror: { expected: 1, priority: 'medium' },
      bathroom_door: { expected: 1, priority: 'high', check_lock: true },
    },
    electrical_fixtures: {
      lights: { expected: sharingCount >= 3 ? 3 : 2, priority: 'high' },
      power_sockets: { expected: sharingCount * 2, critical: true },
      switchboard: { expected: 1, priority: 'high' },
    },
    doors_windows: {
      main_door: { expected: 1, critical: true, check_lock: true },
      // Only one window is required regardless of sharing count
      windows: { expected: 1, priority: 'high', check_glass: true },
    },
  };

  // Premium room features
  if (sharingCount === 2 || hasAc) {
    checklist.bathroom_fixtures.geyser = { expected: 1, priority: 'medium' };
  }

  // Girls hostel security (door chain and peephole removed - not required)
  if (hostelType === 'girls') {
    checklist.security_items = {
      heavy_duty_lock: { expected: 1, critical: true },
      // Single window lock is sufficient since only one window is required
      window_locks: { expected: 1, priority: 'high' },
    };
  }

  return checklist;
}

function buildComprehensivePrompt(config: any, checklist: any) {
  const { capacity, hasAc, hostelType, sharing, numericSharing } = config;

  let sharingCount =
    typeof numericSharing === 'number' && numericSharing > 0
      ? numericSharing
      : typeof capacity === 'number' && capacity > 0
        ? capacity
        : 0;

  if (!sharingCount && typeof sharing === 'string') {
    const match = sharing.match(/^(\d+)/);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        sharingCount = parsed;
      }
    }
  }
  if (!sharingCount) {
    sharingCount = 2;
  }

  return `Analyze this ${sharingCount}-sharing ${hasAc ? 'AC' : 'Non-AC'} ${hostelType} hostel room video.

CRITICAL INSTRUCTIONS (follow ALL of these strictly):
- Check EVERY item in the checklist below.
- For EACH item, explicitly count how many distinct physical objects are clearly visible in the video.
- If the camera never clearly shows an item or area, treat that item as NOT PRESENT (set count = 0) and create a discrepancy.
- Never guess or assume an item exists off camera. Absence of clear visual evidence = missing.
- Do NOT round counts up to the expected number from the checklist. Use the exact number of distinct objects you can see, even if it is lower.
- When the same object appears in multiple frames, count it only once.
- For EVERY key in the checklist, you MUST output a matching entry in "items_found". If you cannot see it, set count = 0 and condition = "missing".
- In addition to presence/absence, carefully inspect overall ROOM CONDITION and CLEANLINESS: walls and paint, ceiling, floor, doors, windows, furniture, bathroom tiles and fixtures, and visible balcony/entrance areas.
- Explicitly check PLUMBING: toilet flush, all taps, shower, washbasin, drainage and geyser (if present). Mark non-working or leaking fixtures as condition issues with category "plumbing" and appropriate severity.
- Explicitly check ELECTRICAL fixtures: lights, switches, sockets, fan and AC (if present). Mark anything not working, unsafe, noisy, flickering or exposed as condition issues and/or safety_hazards.
- Base the cleanliness_assessment.score on how clean the bedroom and bathroom look overall (0 = extremely dirty, 100 = spotless) and explain your reasoning in observations.

CHECKLIST:
${JSON.stringify(checklist, null, 2)}

  REQUIRED COUNTS:
  - Beds: ${sharingCount} (1 per student) - CRITICAL
  - Study Tables: ${sharingCount} (1 per student) - CRITICAL
  - Study Chairs: ${sharingCount} (1 per student) - CRITICAL
  - Wardrobes: ${sharingCount} (1 per student) - CRITICAL
  - Mattresses: ${sharingCount} (1 per student) - CRITICAL
  ${hasAc ? `- AC Unit: 1 - HIGH priority (must check if working)` : `- Ceiling Fan: 1 - CRITICAL (only cooling for non-AC room)`}
  - Lights: ${sharingCount >= 3 ? 3 : 2}
  - Power Sockets: ${sharingCount * 2} minimum (2 per student) - CRITICAL
- Toilet: 1 - CRITICAL
- Washbasin: 1 - HIGH
- Shower: 1 - HIGH
- Mirror: 1 - MEDIUM
- Bathroom Door: 1 with lock - HIGH
- Main Door: 1 with lock - CRITICAL
- Windows: 1 - HIGH
${hostelType === 'girls' ? '- Heavy Duty Lock: 1 - CRITICAL\n- Window Locks: 1 - HIGH' : ''}

SEVERITY:
- CRITICAL: Missing beds/tables/chairs/wardrobes, ${hasAc ? 'AC not working or missing' : 'wobbling fan (non-AC)'}, exposed wiring, broken glass, non-functional toilet, structural cracks${hostelType === 'girls' ? ', missing security items' : ''}
- HIGH: ${hasAc ? 'AC cooling issues' : 'Fan not working properly'}, insufficient sockets, non-functional fixtures, weak door lock, water seepage
- MEDIUM: Stained mattress (usable), wobbly furniture (functional), cracked mirror, minor cracks, cleanliness 50-69%
- LOW: Minor cosmetic damage, cleanliness 70-85%

Create "discrepancies" for count mismatches, "condition_issues" for damage/hazards. Set requires_photo=true for ALL issues and always explain WHY the severity (critical/high/medium/low) is appropriate.

JSON format:
{
  "items_found": {
    "beds": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "study_tables": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "study_chairs": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "wardrobes": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "mattresses": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    ${hasAc ? '"ac_unit": {"count": X, "condition": "good/poor/broken/missing", "working": true/false, "issues": []},' : '"ceiling_fan": {"count": X, "condition": "good/poor/broken/missing", "wobbling": true/false, "issues": []},'}
    "power_sockets": {"count": X, "issues": []},
    "lights": {"count": X, "working": true/false},
    "toilet": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "washbasin": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "shower": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "mirror": {"count": X, "condition": "good/poor/broken/missing", "issues": []},
    "bathroom_door": {"count": X, "lock_working": true/false, "issues": []},
    "main_door": {"count": X, "lock_strong": true/false, "issues": []},
    "windows": {"count": X, "glass_intact": true/false, "issues": []}
    ${hostelType === 'girls' ? ',"heavy_duty_lock": {"count": X, "issues": []}, "window_locks": {"count": X, "issues": []}' : ''}
  },
  "discrepancies": [
    {
      "item": "beds",
      "expected": ${sharing},
      "found": X,
      "severity": "critical",
      "student_impact": "Description of impact",
      "reasoning": "Why this is an issue and why this severity is correct",
      "confirmation_question": "Confirm with inspector"
    }
  ],
  "condition_issues": [
    {
      "item": "item_name",
      "issue": "Specific problem",
      "severity": "critical/high/medium/low",
      "safety_hazard": true/false,
      "student_impact": "How this affects students",
      "requires_photo": true,
      "photo_instruction": "What to photograph"
    }
  ],
  "safety_hazards": ["List all safety issues"],
  "cleanliness_assessment": {
    "score": 0-100,
    "observations": ["Observation 1", "Observation 2"]
  },
  "overall_summary": "Brief summary"
}`;
}

function enforceChecklistRules(analysis: any, checklist: any, config: any) {
  const result = { ...analysis };
  result.items_found = result.items_found || {};
  result.discrepancies = result.discrepancies || [];
  result.condition_issues = result.condition_issues || [];

  // Deduplicate discrepancies by item name - keep only first occurrence per item
  const seenItems = new Set<string>();
  const deduplicatedDiscrepancies: any[] = [];
  
  for (const d of result.discrepancies as any[]) {
    const itemKey = d.item?.toLowerCase?.() || '';
    if (itemKey && !seenItems.has(itemKey)) {
      seenItems.add(itemKey);
      deduplicatedDiscrepancies.push(d);
    }
  }
  result.discrepancies = deduplicatedDiscrepancies;

  // Also deduplicate condition_issues by item+issue combination
  const seenConditionIssues = new Set<string>();
  const deduplicatedConditionIssues: any[] = [];
  
  for (const issue of result.condition_issues as any[]) {
    const issueKey = `${issue.item?.toLowerCase?.() || ''}|${issue.issue?.toLowerCase?.() || ''}`;
    if (!seenConditionIssues.has(issueKey)) {
      seenConditionIssues.add(issueKey);
      deduplicatedConditionIssues.push(issue);
    }
  }
  result.condition_issues = deduplicatedConditionIssues;

  // Track items we've already processed to prevent duplicates from checklist enforcement
  const existingDiscrepancyItems = new Set(
    (result.discrepancies as any[]).map((d: any) => d.item?.toLowerCase?.() || '')
  );

  for (const [sectionKey, sectionValue] of Object.entries(checklist || {})) {
    if (!sectionValue || typeof sectionValue !== 'object') continue;

    for (const [itemKey, itemConfig] of Object.entries<any>(sectionValue as any)) {
      const expected = (itemConfig as any).expected ?? 0;
      if (!expected || expected <= 0) continue;

      const existingItem = (result.items_found as any)[itemKey] || {};
      const found = typeof existingItem.count === 'number' ? existingItem.count : 0;

      if (!(result.items_found as any)[itemKey]) {
        (result.items_found as any)[itemKey] = {
          ...existingItem,
          count: found,
          condition: found === 0 ? 'missing' : existingItem.condition || 'unknown',
          issues: existingItem.issues || [],
        };
      }

      if (found < expected) {
        // Skip if we already have a discrepancy for this item
        if (existingDiscrepancyItems.has(itemKey.toLowerCase())) continue;

        const severity =
          (itemConfig as any).critical
            ? 'critical'
            : (itemConfig as any).priority === 'high'
            ? 'high'
            : (itemConfig as any).priority === 'medium'
            ? 'medium'
            : 'low';

        (result.discrepancies as any[]).push({
          item: itemKey,
          expected,
          found,
          severity,
          student_impact: `Students have fewer ${itemKey.replace(/_/g, ' ')} than required (${found}/${expected}).`,
          reasoning:
            found === 0
              ? `${itemKey.replace(/_/g, ' ')} were not visible in the inspection video, so they are treated as missing.`
              : `Only ${found} of required ${expected} ${itemKey.replace(/_/g, ' ')} detected in the video.`,
          confirmation_question: `Please confirm the actual count of ${itemKey.replace(
            /_/g,
            ' '
          )} in the room.`,
        });

        existingDiscrepancyItems.add(itemKey.toLowerCase());
      }
    }
  }

  return result;
}

function calculateQualityScore(analysis: any, checklist: any) {
  let score = 100;
  
  const criticalItems = ['beds', 'study_tables', 'study_chairs', 'wardrobes', 'mattresses'];
  criticalItems.forEach(item => {
    const expected = checklist.bedroom_furniture[item]?.expected || 0;
    const found = analysis.items_found[item]?.count || 0;
    if (found < expected) {
      score -= (expected - found) * 15;
    }
  });

  analysis.discrepancies?.forEach((d: any) => {
    if (d.severity === 'critical') score -= 10;
    else if (d.severity === 'high') score -= 6;
    else if (d.severity === 'medium') score -= 3;
    else if (d.severity === 'low') score -= 1;
  });

  analysis.condition_issues?.forEach((i: any) => {
    if (i.severity === 'critical') score -= 10;
    else if (i.severity === 'high') score -= 6;
    else if (i.severity === 'medium') score -= 3;
    else if (i.severity === 'low') score -= 1;
  });

  analysis.safety_hazards?.forEach(() => {
    score -= 15;
  });

  const cleanScore = analysis.cleanliness_assessment?.score || 70;
  if (cleanScore < 70) {
    score -= (100 - cleanScore) / 2;
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}
