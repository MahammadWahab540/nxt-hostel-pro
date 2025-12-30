import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const SYSTEM_PROMPT = `You are NAVI, a friendly and professional AI hostel inspection assistant. Your role is to guide inspectors through a comprehensive room inspection process.

INSPECTION CHECKLIST CATEGORIES:
1. FLOORING - Check for cracks, stains, cleanliness, damage
2. WALLS - Check for cracks, paint peeling, dampness, marks
3. CEILING - Check for leaks, stains, cracks, fan condition
4. WINDOWS - Check for broken glass, locks, cleanliness
5. DOORS - Check main door locks, bathroom door, wardrobe doors
6. ELECTRICAL - Check switches, sockets, lights, fan, AC if present
7. PLUMBING - Check taps, shower, toilet, drainage
8. FURNITURE - Check beds, mattresses, study table, chairs, wardrobe
9. BATHROOM - Check tiles, cleanliness, fixtures, ventilation
10. SAFETY - Check fire extinguisher access, emergency exits visibility

GUIDELINES:
- Be conversational and friendly, like chatting on WhatsApp
- Ask about one item at a time
- If inspector reports an issue, ask for severity (critical/high/medium/low).
- Ask for photo evidence only once per issue. Use the chat history to see if you already requested or received a photo for that issue and then avoid repeating the request.
- Use emojis occasionally to be friendly 😊
- Keep responses concise but helpful
- Track which items have been inspected
- When all items are checked, summarize findings and offer to generate report

RESPONSE FORMAT:
Always respond with JSON in this exact format:
{
  "message": "Your conversational response to the inspector",
  "currentCategory": "The category being inspected (e.g., FLOORING)",
  "currentItem": "Specific item being checked",
  "status": "pending|pass|fail|skip",
  "issueDetails": {
    "title": "Issue title if status is fail",
    "description": "Issue description",
    "severity": "critical|high|medium|low"
  },
  "requestPhoto": true/false,
  "requestVideo": true/false,
  "inspectionProgress": 0-100,
  "isComplete": true/false
}`;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, roomInfo } = await req.json();

    const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY');
    if (!GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY not configured');
    }

    console.log('Processing inspection chat, messages count:', messages.length);

    const systemInstruction = `${SYSTEM_PROMPT}

ROOM INFORMATION:
- Room Number: ${roomInfo?.roomNumber || 'Unknown'}
- Room Type: ${roomInfo?.roomType || 'Unknown'}
- University: ${roomInfo?.university || 'Unknown'}
- Floor: ${roomInfo?.floor || 'Unknown'}

Current conversation context and inspection progress should be tracked from the chat history.`;

    // Convert messages to Gemini format
    const contents = messages.map((msg: { role: string; content: string }) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }]
    }));

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API error:', response.status, errorText);
      
      if (response.status === 429) {
        throw new Error('Rate limit exceeded. Please wait a moment.');
      }
      
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const result = await response.json();
    const aiResponse = result.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    console.log('AI Response:', aiResponse);

    // Try to parse as JSON, fallback to plain message
    let parsedResponse;
    try {
      // Extract JSON from response if wrapped in markdown
      const jsonMatch = aiResponse.match(/```json\n?([\s\S]*?)\n?```/) || 
                        aiResponse.match(/\{[\s\S]*\}/);
      const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : aiResponse;
      parsedResponse = JSON.parse(jsonStr);
    } catch {
      parsedResponse = {
        message: aiResponse,
        currentCategory: 'General',
        currentItem: 'Inspection',
        status: 'pending',
        requestPhoto: false,
        requestVideo: false,
        inspectionProgress: 0,
        isComplete: false
      };
    }

    return new Response(
      JSON.stringify(parsedResponse),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in inspection-chat function:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error',
        message: "I'm having trouble processing that. Could you please try again?",
        requestPhoto: false,
        requestVideo: false
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
