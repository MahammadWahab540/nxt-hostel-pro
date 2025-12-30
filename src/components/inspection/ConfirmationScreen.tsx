import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Camera, CheckCircle, XCircle, AlertTriangle, CheckCheck } from "lucide-react";
import { toast } from "sonner";

interface ConfirmationScreenProps {
  analysis: any;
  onConfirmAll: (confirmedIssuesWithEvidence: any[]) => void;
}

export default function ConfirmationScreen({ analysis, onConfirmAll }: ConfirmationScreenProps) {
  const [confirmations, setConfirmations] = useState<Record<number, boolean | number>>({});
  const [evidencePhotos, setEvidencePhotos] = useState<Record<number, File[]>>({});

  // Deduplicate issues - combine similar items into single entries
  const deduplicateIssues = (items: any[]) => {
    const seen = new Map<string, any>();
    items?.forEach((item) => {
      const key = item.item?.toLowerCase().replace(/[^a-z0-9]/g, '') || '';
      if (!seen.has(key)) {
        seen.set(key, item);
      }
    });
    return Array.from(seen.values());
  };

  const uniqueDiscrepancies = deduplicateIssues(analysis.discrepancies || []);
  const uniqueConditionIssues = deduplicateIssues(analysis.condition_issues || []);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'destructive';
      case 'high': return 'default';
      case 'medium': return 'secondary';
      default: return 'outline';
    }
  };

  const handleConfirm = (index: number, value: boolean | number) => {
    setConfirmations(prev => ({ ...prev, [index]: value }));
  };

  const getIssueStatus = (idx: number, expected: number) => {
    const confirmation = confirmations[idx];
    if (confirmation === true) return { willReport: true, reason: "Inspector confirmed issue" };
    
    const actualCount = typeof confirmation === "number" ? confirmation : 
                       (typeof analysis.discrepancies?.[idx]?.found === "number" ? analysis.discrepancies[idx].found : 0);
    
    if (actualCount < expected) {
      return { willReport: true, reason: `Will report: ${actualCount} found < ${expected} expected` };
    }
    return { willReport: false, reason: `Won't report: ${actualCount} found ≥ ${expected} expected` };
  };

  const handlePhotoCapture = async (index: number) => {
    try {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*,video/*';
      input.capture = 'environment' as any;
      input.multiple = true;
      
      input.onchange = (e) => {
        const files = Array.from((e.target as HTMLInputElement).files || []);
        setEvidencePhotos(prev => ({
          ...prev,
          [index]: [...(prev[index] || []), ...files]
        }));
        toast.success(`${files.length} photo(s) added`);
      };
      
      input.click();
    } catch (error) {
      toast.error("Failed to capture photo");
    }
  };

  const removePhoto = (issueIndex: number, photoIndex: number) => {
    setEvidencePhotos(prev => ({
      ...prev,
      [issueIndex]: prev[issueIndex].filter((_, i) => i !== photoIndex)
    }));
  };

  const canProceed = () => {
    const discrepancyCount = uniqueDiscrepancies.length;

    // Every discrepancy must be explicitly confirmed (YES/NO or exact count)
    const allDiscrepanciesConfirmed = Array.from({ length: discrepancyCount }).every(
      (_, idx) => confirmations[idx] !== undefined
    );

    // Photos are now optional - report can be generated without photos
    return allDiscrepanciesConfirmed;
  };

  const handleSubmit = () => {
    const discrepancyCount = uniqueDiscrepancies.length;

    const discrepancyIssues = uniqueDiscrepancies.map((d: any, idx: number) => {
      const confirmationValue = confirmations[idx];
      
      // Get actual count from inspector input or AI's found value
      const actualCount = typeof confirmationValue === "number"
          ? confirmationValue
          : (typeof d.found === "number" ? d.found : 0);

      // Get expected count from AI analysis
      const expected = typeof d.expected === "number" ? d.expected : 0;

      // Determine if this should be reported as an issue
      let confirmed = false;
      
      if (confirmationValue === true) {
        // Inspector explicitly confirmed the issue exists
        confirmed = true;
      } else if (confirmationValue === false || typeof confirmationValue === "number") {
        // Inspector said "AI is wrong" OR provided exact count
        // Only report if actual count is LESS than expected
        confirmed = actualCount < expected;
      } else {
        // No response from inspector - use AI's assessment
        confirmed = actualCount < expected;
      }

      return {
        ...d,
        confirmed,
        actualCount,
        expected,
        evidence: evidencePhotos[idx] || [],
      };
    });

    const conditionIssues = uniqueConditionIssues.map((i: any, idx: number) => ({
      ...i,
      confirmed: true,
      evidence: evidencePhotos[discrepancyCount + idx] || [],
    }));

    const confirmedIssuesWithEvidence = [...discrepancyIssues, ...conditionIssues];
    onConfirmAll(confirmedIssuesWithEvidence);
  };

  return (
    <div className="min-h-screen bg-background p-2 sm:p-4 pb-32">
      <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6">
        <div className="space-y-1 sm:space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold">Confirm AI Findings</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Review and confirm each issue, then provide photo evidence
          </p>
        </div>

        {uniqueDiscrepancies.length > 0 && (
          <div className="space-y-3 sm:space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-semibold flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-destructive" />
                Item Discrepancies ({uniqueDiscrepancies.length}) <span className="text-destructive">*</span>
              </h2>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const newConfirmations: Record<number, boolean> = {};
                  uniqueDiscrepancies.forEach((_: any, idx: number) => {
                    newConfirmations[idx] = true;
                  });
                  setConfirmations(prev => ({ ...prev, ...newConfirmations }));
                  toast.success('All discrepancies confirmed');
                }}
                className="text-xs sm:text-sm"
              >
                <CheckCheck className="h-4 w-4 mr-1" />
                Confirm All Issues
              </Button>
            </div>
            {uniqueDiscrepancies.map((item: any, idx: number) => {
              const expected = typeof item.expected === "number" ? item.expected : 0;
              const status = getIssueStatus(idx, expected);
              
              return (
              <Card key={idx} className="p-3 sm:p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 sm:gap-4">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <h3 className="font-semibold capitalize text-sm sm:text-base">{item.item.replace(/_/g, ' ')}</h3>
                      <Badge variant={getSeverityColor(item.severity)}>
                        {item.severity}
                      </Badge>
                      {confirmations[idx] !== undefined && (
                        <Badge variant={status.willReport ? "destructive" : "secondary"} className="text-xs">
                          {status.willReport ? "📋 Will Report" : "✓ Won't Report"}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mb-2">
                      <strong>Expected:</strong> {item.expected} | <strong>AI Found:</strong> {item.found}
                    </p>
                    <p className="text-sm mb-2">{item.student_impact}</p>
                    <p className="text-sm font-medium">{item.confirmation_question}</p>
                    {confirmations[idx] !== undefined && (
                      <p className="text-xs text-muted-foreground mt-2 italic">
                        {status.reason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <Button
                    size="sm"
                    variant={confirmations[idx] === true ? "default" : "outline"}
                    onClick={() => handleConfirm(idx, true)}
                    className="flex-1"
                  >
                    <CheckCircle className="h-4 w-4 mr-1" />
                    <span className="text-xs sm:text-sm">YES, CONFIRM</span>
                  </Button>
                  <Button
                    size="sm"
                    variant={confirmations[idx] === false ? "default" : "outline"}
                    onClick={() => handleConfirm(idx, false)}
                    className="flex-1"
                  >
                    <XCircle className="h-4 w-4 mr-1" />
                    <span className="text-xs sm:text-sm">NO, AI WRONG</span>
                  </Button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm whitespace-nowrap font-medium">Actual count present: <span className="text-destructive">*</span></span>
                    <Input
                      type="number"
                      min="0"
                      placeholder="Enter actual count"
                      value={typeof confirmations[idx] === "number" ? confirmations[idx] : ""}
                      onChange={(e) => handleConfirm(idx, parseInt(e.target.value) || 0)}
                      className="flex-1"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground pl-1">
                    💡 Enter actual count to override AI. Issue reports only if actual {"<"} expected ({expected})
                  </p>
                </div>

                {/* Photo evidence required for discrepancies too */}
                <div className="space-y-2 pt-2 border-t">
                  <Button
                    onClick={() => handlePhotoCapture(idx)}
                    variant={evidencePhotos[idx]?.length > 0 ? "outline" : "default"}
                    size="sm"
                    className="w-full"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    <span className="text-xs sm:text-sm">
                      {evidencePhotos[idx]?.length > 0 ? `ADD MORE (${evidencePhotos[idx].length} added)` : 'TAKE PHOTO EVIDENCE (REQUIRED)'}
                    </span>
                  </Button>

                  {evidencePhotos[idx]?.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {evidencePhotos[idx].map((photo, photoIdx) => (
                        <div key={photoIdx} className="relative aspect-square">
                          {photo.type.startsWith('video/') ? (
                            <video
                              src={URL.createObjectURL(photo)}
                              className="w-full h-full object-cover rounded"
                              controls
                            />
                          ) : (
                            <img
                              src={URL.createObjectURL(photo)}
                              alt={`Evidence ${photoIdx + 1}`}
                              className="w-full h-full object-cover rounded"
                            />
                          )}
                          <Button
                            size="sm"
                            variant="destructive"
                            className="absolute top-1 right-1 h-6 w-6 p-0 text-sm"
                            onClick={() => removePhoto(idx, photoIdx)}
                          >
                            ×
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {(!evidencePhotos[idx] || evidencePhotos[idx].length === 0) && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                      <p className="text-xs sm:text-sm text-amber-700 font-medium">📷 Photo evidence recommended (optional)</p>
                    </div>
                  )}
                </div>
              </Card>
              );
            })}
          </div>
        )}

        {uniqueConditionIssues.length > 0 && (
          <div className="space-y-3 sm:space-y-4">
            <h2 className="text-lg sm:text-xl font-semibold flex items-center gap-2">
              <Camera className="h-5 w-5 text-primary" />
              Condition Issues ({uniqueConditionIssues.length})
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground bg-amber-50 dark:bg-amber-950 p-3 rounded-lg border border-amber-200 dark:border-amber-800">
              📸 <strong>Important:</strong> Take clear photos showing the issue for each item below. Photos will appear in the final inspection report.
            </p>
            {uniqueConditionIssues.map((issue: any, idx: number) => {
              const issueIndex = uniqueDiscrepancies.length + idx;
              const photos = evidencePhotos[issueIndex] || [];

              return (
                <Card key={idx} className="p-3 sm:p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2 sm:gap-4">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <h3 className="font-semibold capitalize text-sm sm:text-base">{issue.item.replace(/_/g, ' ')}</h3>
                        <Badge variant={getSeverityColor(issue.severity)}>
                          {issue.severity}
                        </Badge>
                        {issue.safety_hazard && (
                          <Badge variant="destructive">
                            <AlertTriangle className="h-3 w-3 mr-1" />
                            SAFETY HAZARD
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm mb-2"><strong>Issue:</strong> {issue.issue}</p>
                      <p className="text-sm mb-2">{issue.student_impact}</p>
                      <p className="text-sm text-muted-foreground italic">{issue.photo_instruction}</p>
                    </div>
                  </div>

                  <Button
                    onClick={() => handlePhotoCapture(issueIndex)}
                    variant={photos.length > 0 ? "outline" : "default"}
                    size="sm"
                    className="w-full"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    <span className="text-xs sm:text-sm">
                      {photos.length > 0 ? `ADD MORE (${photos.length} added)` : 'TAKE PHOTO / VIDEO'}
                    </span>
                  </Button>

                  {photos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {photos.map((photo, photoIdx) => (
                        <div key={photoIdx} className="relative aspect-square">
                          {photo.type.startsWith('video/') ? (
                            <video
                              src={URL.createObjectURL(photo)}
                              className="w-full h-full object-cover rounded"
                              controls
                            />
                          ) : (
                            <img
                              src={URL.createObjectURL(photo)}
                              alt={`Evidence ${photoIdx + 1}`}
                              className="w-full h-full object-cover rounded"
                            />
                          )}
                          <Button
                            size="sm"
                            variant="destructive"
                            className="absolute top-1 right-1 h-6 w-6 p-0 text-sm"
                            onClick={() => removePhoto(issueIndex, photoIdx)}
                          >
                            ×
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {photos.length === 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                      <p className="text-xs sm:text-sm text-amber-700 font-medium">📷 Photo evidence recommended (optional)</p>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}

        <div className="fixed bottom-0 left-0 right-0 bg-background/95 backdrop-blur-sm p-3 sm:p-4 border-t shadow-lg z-50">
          <div className="max-w-3xl mx-auto space-y-2">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-medium">
                Confirmed: {Object.keys(confirmations).length} / {uniqueDiscrepancies.length + uniqueConditionIssues.length}
              </span>
              <span className="text-muted-foreground">
                Photos: {Object.values(evidencePhotos).flat().length}
              </span>
            </div>
            <Button
              onClick={handleSubmit}
              disabled={!canProceed()}
              size="lg"
              className="w-full text-sm sm:text-base"
            >
              <CheckCircle className="mr-2 h-4 w-4 sm:h-5 sm:w-5" />
              {canProceed() ? 'GENERATE REPORT' : 'COMPLETE ALL CONFIRMATIONS'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
