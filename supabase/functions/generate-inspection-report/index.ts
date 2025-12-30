import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Generate category scores based on issues found
function generateCategoryScoresFromIssues(issues: any[]) {
  // Define all categories with default perfect scores
  const categories: Record<string, { score: number; status: string; notes: string; issueCount: number }> = {
    flooring: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    walls: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    ceiling: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    windows: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    doors: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    electrical: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    plumbing: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    furniture: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    bathroom: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    cleanliness: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
    safety: { score: 100, status: 'Good', notes: 'No issues detected', issueCount: 0 },
  };

  // Map issue titles/descriptions to categories
  const categoryKeywords: Record<string, string[]> = {
    furniture: ['bed', 'table', 'chair', 'wardrobe', 'mattress', 'desk', 'cupboard', 'furniture'],
    electrical: ['socket', 'switch', 'light', 'fan', 'ac', 'wiring', 'electrical', 'power'],
    plumbing: ['tap', 'water', 'pipe', 'drain', 'geyser', 'leak', 'plumbing'],
    bathroom: ['toilet', 'washbasin', 'shower', 'bathroom', 'mirror'],
    doors: ['door', 'lock', 'handle'],
    windows: ['window', 'glass', 'curtain'],
    flooring: ['floor', 'tile', 'carpet'],
    walls: ['wall', 'paint', 'crack'],
    ceiling: ['ceiling', 'roof'],
    cleanliness: ['clean', 'dust', 'dirt', 'stain'],
    safety: ['safety', 'hazard', 'fire', 'emergency'],
  };

  // Severity deductions - proportional deduction per issue
  const severityDeductions: Record<string, number> = {
    critical: 40,
    high: 25,
    medium: 15,
    low: 8,
  };

  // Process each issue and assign to category
  (issues || []).forEach((issue: any) => {
    const titleLower = (issue.title || '').toLowerCase();
    const descLower = (issue.description || '').toLowerCase();
    const combinedText = `${titleLower} ${descLower}`;
    
    // Find matching category
    let matchedCategory = 'furniture'; // default
    for (const [category, keywords] of Object.entries(categoryKeywords)) {
      if (keywords.some(keyword => combinedText.includes(keyword))) {
        matchedCategory = category;
        break;
      }
    }
    
    // Apply deduction to the category
    const deduction = severityDeductions[issue.severity] || 10;
    categories[matchedCategory].score = Math.max(0, categories[matchedCategory].score - deduction);
    categories[matchedCategory].issueCount++;
    categories[matchedCategory].notes = `${categories[matchedCategory].issueCount} issue(s) found`;
  });

  // Set status based on score
  Object.keys(categories).forEach(key => {
    const cat = categories[key];
    if (cat.score >= 80) {
      cat.status = 'Good';
    } else if (cat.score >= 50) {
      cat.status = 'Fair';
    } else {
      cat.status = 'Poor';
    }
  });

  // Return without issueCount (internal tracking)
  const result: Record<string, { score: number; status: string; notes: string }> = {};
  Object.entries(categories).forEach(([key, value]) => {
    result[key] = { score: value.score, status: value.status, notes: value.notes };
  });

  return result;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { chatHistory, roomInfo, issues, mediaFiles } = await req.json();

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY not configured');
    }

    console.log('Generating inspection report with Lovable AI...');
    console.log('Room:', roomInfo);
    console.log('Issues count:', issues?.length || 0);
    console.log('Media files count:', mediaFiles?.length || 0);
    console.log('Chat messages count:', chatHistory?.length || 0);

    // Build comprehensive prompt from chat history
    const conversationSummary = chatHistory?.map((msg: any, idx: number) => 
      `[${msg.role.toUpperCase()}${msg.hasMedia ? ' + ' + msg.mediaType : ''}]: ${msg.content}`
    ).join('\n\n') || 'No conversation recorded';

    const issuesSummary = issues?.map((issue: any, idx: number) => `
Issue ${idx + 1}: ${issue.title}
- Description: ${issue.description}
- Severity Level: ${issue.severity.toUpperCase()}
- Why this severity: ${
  issue.severity === 'critical' ? 'This issue prevents the room from being occupied and poses safety risks or violates basic living standards.' :
  issue.severity === 'high' ? 'This issue significantly impacts student comfort and must be resolved before occupancy.' :
  issue.severity === 'medium' ? 'This issue affects comfort and should be addressed soon but does not block occupancy.' :
  'This is a minor issue that can be addressed during regular maintenance.'
}
- Category: ${issue.category}
`).join('\n') || 'All checklist items verified - no issues detected';

    const prompt = `You are an expert hostel/dormitory inspection report generator. Generate a comprehensive, professional inspection report based on the complete inspection conversation and findings.

ROOM INFORMATION:
- Room Number: ${roomInfo?.roomNumber || 'Unknown'}
- Room Type: ${roomInfo?.roomType || 'Unknown'}
- University Name: ${roomInfo?.university || 'Unknown'}
- University Location: ${roomInfo?.universityLocation || 'Unknown'}
- Hostel Type: ${roomInfo?.hostelType || 'Not specified'}
- Hostel / Block Name: ${roomInfo?.block || 'Not specified'}
- Floor: ${roomInfo?.floor || 'Unknown'}
- Inspection Date: ${new Date().toLocaleDateString()}

COMPLETE INSPECTION CONVERSATION:
${conversationSummary}

ISSUES IDENTIFIED DURING INSPECTION:
${issuesSummary}

MEDIA EVIDENCE CAPTURED:
${mediaFiles?.length || 0} photos/videos were captured during this inspection
${mediaFiles?.map((m: any, i: number) => `- ${i + 1}. ${m.type}: ${m.name || 'captured media'}`).join('\n') || ''}

IMPORTANT SCORING RULES:
1. Category scores MUST be proportional. If 1 out of 2 switches is missing, electrical score should be 50%, NOT 0%.
2. If a door lock is missing but the door itself is fine, doors score should reflect that (e.g., 60-70%), NOT 100%.
3. Calculate each category score based on: (working items / total items) × 100
4. Only give 0% if ALL items in a category are non-functional or missing.
5. Only give 100% if ALL items in a category are perfect with no issues.

CRITICAL: Your summary counts MUST match the actual issues provided:
- totalIssues: ${issues?.length || 0}
- criticalIssues: ${issues?.filter((i: any) => i.severity === 'critical').length || 0}
- highIssues: ${issues?.filter((i: any) => i.severity === 'high').length || 0}
- mediumIssues: ${issues?.filter((i: any) => i.severity === 'medium').length || 0}
- lowIssues: ${issues?.filter((i: any) => i.severity === 'low').length || 0}

Calculate overallScore based on these issues:
- Start with 100 points
- Subtract 25 points per critical issue
- Subtract 15 points per high issue  
- Subtract 8 points per medium issue
- Subtract 3 points per low issue
- Minimum score is 0

Generate a detailed inspection report in this EXACT JSON format:
{
  "summary": {
    "overallScore": <0-100 score based on severity and number of issues>,
    "status": "<Pass/Needs Attention/Fail>",
    "totalIssues": <total number of all issues found>,
    "criticalIssues": <count>,
    "highIssues": <count>,
    "mediumIssues": <count>,
    "lowIssues": <count>
  },
  "executiveSummary": "<2-3 paragraphs summarizing the key findings, overall condition, and immediate concerns>",
  "categoryScores": {
    "flooring": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "walls": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "ceiling": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "windows": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "doors": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "electrical": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "plumbing": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "furniture": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "bathroom": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" },
    "cleanliness": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<overall cleanliness>" },
    "safety": { "score": <proportional 0-100>, "status": "<Good/Fair/Poor>", "notes": "<specific observations>" }
  },
  "detailedFindings": [
    {
      "category": "<Category name>",
      "item": "<Specific item inspected>",
      "status": "<Pass/Fail>",
      "issue": "<Issue description if failed, null if passed>",
      "severity": "<critical/high/medium/low or null if passed>",
      "recommendation": "<Specific action to fix if failed>"
    }
  ],
  "recommendations": [
    {
      "priority": "<Immediate/Short-term/Long-term>",
      "action": "<Specific recommended action>",
      "estimatedCost": "<Cost estimate if applicable>",
      "timeframe": "<When this should be addressed>"
    }
  ],
  "conclusion": "<Final assessment paragraph summarizing the room's readiness and key action items>"
}

Be thorough and include EVERY observation from the conversation. Score appropriately based on the actual condition observed.`;

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          {
            role: 'system',
            content: 'You are an expert hostel inspection report generator. Always respond with valid JSON only, no markdown formatting or code blocks.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Lovable AI error:', response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please wait and try again.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: 'AI credits exhausted. Please add credits to continue.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // For other AI errors, fall back to a deterministic, issue-based report
      console.warn('AI API error, falling back to issue-based report');

      const criticalCount = issues?.filter((i: any) => i.severity === 'critical').length || 0;
      const highCount = issues?.filter((i: any) => i.severity === 'high').length || 0;
      const mediumCount = issues?.filter((i: any) => i.severity === 'medium').length || 0;
      const lowCount = issues?.filter((i: any) => i.severity === 'low').length || 0;
      const totalIssues = issues?.length || 0;

      const baseScore = 100;
      const deductions = (criticalCount * 25) + (highCount * 15) + (mediumCount * 8) + (lowCount * 3);
      const overallScore = Math.max(0, baseScore - deductions);

      // Generate category scores from issues
      const categoryScores = generateCategoryScoresFromIssues(issues);

      const fallbackReport = {
        summary: {
          overallScore,
          status: overallScore >= 90 ? 'Pass' : overallScore >= 70 ? 'Needs Attention' : 'Fail',
          totalIssues,
          criticalIssues: criticalCount,
          highIssues: highCount,
          mediumIssues: mediumCount,
          lowIssues: lowCount
        },
        executiveSummary: `This inspection of Room ${roomInfo?.roomNumber} at ${roomInfo?.university} identified ${totalIssues} issues requiring attention. ${criticalCount > 0 ? `There are ${criticalCount} critical issues that need immediate attention. ` : ''}The room ${overallScore >= 70 ? 'is generally in acceptable condition but requires maintenance.' : 'requires significant repairs before it can be occupied.'}`,
        categoryScores,
        detailedFindings: issues?.map((issue: any) => ({
          category: issue.category,
          item: issue.title,
          status: 'Fail',
          issue: issue.description,
          severity: issue.severity,
          recommendation: `Address the ${issue.severity} priority ${issue.category.toLowerCase()} issue: ${issue.title}`
        })) || [],
        recommendations: issues?.filter((i: any) => i.severity === 'critical' || i.severity === 'high').map((issue: any) => ({
          priority: issue.severity === 'critical' ? 'Immediate' : 'Short-term',
          action: `Fix ${issue.title}: ${issue.description}`,
          timeframe: issue.severity === 'critical' ? 'Within 24 hours' : 'Within 1 week'
        })) || [],
        conclusion: `Room ${roomInfo?.roomNumber} received an overall score of ${overallScore}%. ${totalIssues > 0 ? `${totalIssues} issues were identified during the inspection.` : 'No significant issues were found.'} ${overallScore < 70 ? 'The room is not ready for occupancy until critical issues are resolved.' : 'The room is generally fit for occupancy with noted maintenance items.'}`,
        rawResponse: `AI gateway error ${response.status}: ${errorText}`
      };

      return new Response(
        JSON.stringify({ report: fallbackReport }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const result = await response.json();
    const aiResponse = result.choices?.[0]?.message?.content || '';
    
    console.log('Report generated successfully, parsing response...');

    // Parse JSON from response
    let report;
    try {
      // Try to extract JSON from the response
      const jsonMatch = aiResponse.match(/```json\n?([\s\S]*?)\n?```/) || 
                        aiResponse.match(/```\n?([\s\S]*?)\n?```/) ||
                        aiResponse.match(/\{[\s\S]*\}/);
      const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : aiResponse;
      report = JSON.parse(jsonStr.trim());
      console.log('Report parsed successfully');
    } catch (parseError) {
      console.error('Failed to parse report JSON:', parseError);
      console.log('Raw response:', aiResponse.substring(0, 500));
      
      // Generate a fallback report based on the issues
      const criticalCount = issues?.filter((i: any) => i.severity === 'critical').length || 0;
      const highCount = issues?.filter((i: any) => i.severity === 'high').length || 0;
      const mediumCount = issues?.filter((i: any) => i.severity === 'medium').length || 0;
      const lowCount = issues?.filter((i: any) => i.severity === 'low').length || 0;
      const totalIssues = issues?.length || 0;
      
      // Calculate score based on issues
      const baseScore = 100;
      const deductions = (criticalCount * 25) + (highCount * 15) + (mediumCount * 8) + (lowCount * 3);
      const overallScore = Math.max(0, baseScore - deductions);
      
      // Generate category scores from issues
      const categoryScores = generateCategoryScoresFromIssues(issues);
      
      report = {
        summary: {
          overallScore,
          status: overallScore >= 90 ? 'Pass' : overallScore >= 70 ? 'Needs Attention' : 'Fail',
          totalIssues,
          criticalIssues: criticalCount,
          highIssues: highCount,
          mediumIssues: mediumCount,
          lowIssues: lowCount
        },
        executiveSummary: `This inspection of Room ${roomInfo?.roomNumber} at ${roomInfo?.university} identified ${totalIssues} issues requiring attention. ${criticalCount > 0 ? `There are ${criticalCount} critical issues that need immediate attention. ` : ''}The room ${overallScore >= 70 ? 'is generally in acceptable condition but requires maintenance.' : 'requires significant repairs before it can be occupied.'}`,
        categoryScores,
        detailedFindings: issues?.map((issue: any) => ({
          category: issue.category,
          item: issue.title,
          status: 'Fail',
          issue: issue.description,
          severity: issue.severity,
          recommendation: `Address the ${issue.severity} priority ${issue.category.toLowerCase()} issue: ${issue.title}`
        })) || [],
        recommendations: issues?.filter((i: any) => i.severity === 'critical' || i.severity === 'high').map((issue: any) => ({
          priority: issue.severity === 'critical' ? 'Immediate' : 'Short-term',
          action: `Fix ${issue.title}: ${issue.description}`,
          timeframe: issue.severity === 'critical' ? 'Within 24 hours' : 'Within 1 week'
        })) || [],
        conclusion: `Room ${roomInfo?.roomNumber} received an overall score of ${overallScore}%. ${totalIssues > 0 ? `${totalIssues} issues were identified during the inspection.` : 'No significant issues were found.'} ${overallScore < 70 ? 'The room is not ready for occupancy until critical issues are resolved.' : 'The room is generally fit for occupancy with noted maintenance items.'}`,
        rawResponse: aiResponse
      };
    }

    return new Response(
      JSON.stringify({ report }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in generate-inspection-report function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
