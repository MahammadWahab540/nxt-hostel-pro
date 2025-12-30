export const AI_CONFIG = {
  USE_MOCK_AI: true, // Set to false when you get API key
  MOCK_RESPONSE_DELAY: 1500,
  CLAUDE_MODEL: 'claude-sonnet-4-20250514',
  CLAUDE_MAX_TOKENS: 1000,
};

export interface ChecklistItem {
  id: string;
  category: string;
  label: string;
  status: 'pending' | 'pass' | 'fail' | 'skip';
  evidenceRequired: boolean;
}

export const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: '1', category: 'Cleanliness', label: 'Floor condition', status: 'pending', evidenceRequired: true },
  { id: '2', category: 'Cleanliness', label: 'Walls and ceiling', status: 'pending', evidenceRequired: true },
  { id: '3', category: 'Cleanliness', label: 'Windows and doors', status: 'pending', evidenceRequired: false },
  { id: '4', category: 'Furniture', label: 'Bed condition', status: 'pending', evidenceRequired: true },
  { id: '5', category: 'Furniture', label: 'Study table and chair', status: 'pending', evidenceRequired: true },
  { id: '6', category: 'Furniture', label: 'Wardrobe/storage', status: 'pending', evidenceRequired: false },
  { id: '7', category: 'Electrical', label: 'Light fixtures working', status: 'pending', evidenceRequired: false },
  { id: '8', category: 'Electrical', label: 'Power outlets', status: 'pending', evidenceRequired: false },
  { id: '9', category: 'Electrical', label: 'Fan/AC working', status: 'pending', evidenceRequired: true },
  { id: '10', category: 'Plumbing', label: 'Bathroom cleanliness', status: 'pending', evidenceRequired: true },
  { id: '11', category: 'Plumbing', label: 'Water pressure', status: 'pending', evidenceRequired: false },
  { id: '12', category: 'Plumbing', label: 'Drainage working', status: 'pending', evidenceRequired: false },
  { id: '13', category: 'Safety', label: 'Door lock working', status: 'pending', evidenceRequired: false },
  { id: '14', category: 'Safety', label: 'Window grills secure', status: 'pending', evidenceRequired: false },
  { id: '15', category: 'Safety', label: 'No exposed wiring', status: 'pending', evidenceRequired: true },
];

export interface MockAIResponse {
  action: 'pass' | 'fail' | 'skip' | 'ask_clarification';
  issue?: {
    title: string;
    description: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    studentImpact: string;
    estimatedCost: number;
    estimatedDays: number;
  };
  naviSays: string;
  moveToNext: boolean;
}

export const mockClaudeAPI = async (
  speech: string,
  currentItem: ChecklistItem
): Promise<MockAIResponse> => {
  // Simulate API delay
  await new Promise(resolve => setTimeout(resolve, AI_CONFIG.MOCK_RESPONSE_DELAY));
  
  const lower = speech.toLowerCase();
  
  // Check for affirmative responses
  if (
    lower.includes('yes') || 
    lower.includes('good') || 
    lower.includes('fine') || 
    lower.includes('okay') ||
    lower.includes('ok') ||
    lower.includes('working') ||
    lower.includes('clean')
  ) {
    return {
      action: 'pass',
      naviSays: `Excellent! ${currentItem.label} is in good condition. ${currentItem.evidenceRequired ? 'Please take a photo to confirm.' : 'Moving to the next item.'}`,
      moveToNext: !currentItem.evidenceRequired
    };
  }
  
  // Check for negative responses / issues
  if (
    lower.includes('no') || 
    lower.includes('issue') || 
    lower.includes('broken') ||
    lower.includes('damaged') ||
    lower.includes('dirty') ||
    lower.includes('not working') ||
    lower.includes('problem')
  ) {
    // Determine severity based on category
    let severity: 'critical' | 'high' | 'medium' | 'low' = 'medium';
    let estimatedCost = 2000;
    let estimatedDays = 1;
    
    if (currentItem.category === 'Safety' || lower.includes('critical') || lower.includes('urgent')) {
      severity = 'critical';
      estimatedCost = 8000;
      estimatedDays = 3;
    } else if (currentItem.category === 'Electrical' || currentItem.category === 'Plumbing') {
      severity = 'high';
      estimatedCost = 5000;
      estimatedDays = 2;
    }
    
    return {
      action: 'fail',
      issue: {
        title: `Issue with ${currentItem.label}`,
        description: speech,
        severity,
        studentImpact: severity === 'critical' 
          ? 'Room cannot be occupied - immediate action required'
          : severity === 'high'
          ? 'Students will face significant inconvenience'
          : 'Minor inconvenience to students',
        estimatedCost,
        estimatedDays
      },
      naviSays: `I've noted this ${severity} priority issue with ${currentItem.label}. Please take a photo to document it clearly.`,
      moveToNext: false
    };
  }
  
  // Check for skip
  if (lower.includes('skip') || lower.includes('later') || lower.includes('not applicable')) {
    return {
      action: 'skip',
      naviSays: `Okay, skipping ${currentItem.label}. Moving to the next item.`,
      moveToNext: true
    };
  }
  
  // Unclear response
  return {
    action: 'ask_clarification',
    naviSays: `I didn't quite catch that. For ${currentItem.label}, please say "yes" if everything looks good, or describe the issue if something's wrong. You can also say "skip" to move on.`,
    moveToNext: false
  };
};
