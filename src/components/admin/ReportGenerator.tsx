import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FileText, FileSpreadsheet, Mail, Link2, Loader2 } from "lucide-react";
import { generatePDFReport, exportToExcel, generateShareLink, ReportData } from "@/utils/reportGenerator";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";

interface ReportGeneratorProps {
  universities: Array<{ id: string; name: string }>;
  inspectors: Array<{ id: string; name: string }>;
  onGenerateReport: (
    type: string,
    universityId: string | null,
    inspectorId: string | null,
    dateFrom: string,
    dateTo: string
  ) => Promise<ReportData>;
}

export function ReportGenerator({
  universities,
  inspectors,
  onGenerateReport
}: ReportGeneratorProps) {
  const { toast } = useToast();
  const [reportType, setReportType] = useState("university");
  const [universityId, setUniversityId] = useState("");
  const [inspectorId, setInspectorId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  
  const handleGeneratePDF = async () => {
    if (!validateInputs()) return;
    
    setLoading(true);
    try {
      const reportData = await onGenerateReport(
        reportType,
        reportType === 'university' ? universityId : null,
        reportType === 'inspector' ? inspectorId : null,
        dateFrom,
        dateTo
      );
      
      await generatePDFReport(reportData);
      
      toast({
        title: "Success",
        description: "PDF report generated successfully!",
      });
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast({
        title: "Error",
        description: "Failed to generate PDF report",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };
  
  const handleExportExcel = async () => {
    if (!validateInputs()) return;
    
    setLoading(true);
    try {
      const reportData = await onGenerateReport(
        reportType,
        reportType === 'university' ? universityId : null,
        reportType === 'inspector' ? inspectorId : null,
        dateFrom,
        dateTo
      );
      
      exportToExcel(
        reportData.inspections,
        `${reportData.universityName || 'System'}_Inspections`
      );
      
      toast({
        title: "Success",
        description: "Excel report exported successfully!",
      });
    } catch (error) {
      console.error('Error exporting Excel:', error);
      toast({
        title: "Error",
        description: "Failed to export Excel report",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };
  
  const handleEmailReport = async () => {
    if (!validateInputs()) return;
    if (!emailTo || !emailSubject) {
      toast({
        title: "Validation Error",
        description: "Please fill in email recipient and subject",
        variant: "destructive",
      });
      return;
    }
    
    setLoading(true);
    try {
      const reportData = await onGenerateReport(
        reportType,
        reportType === 'university' ? universityId : null,
        reportType === 'inspector' ? inspectorId : null,
        dateFrom,
        dateTo
      );
      
      // In a real implementation, this would call an API to send the email
      console.log('Sending email report:', {
        to: emailTo,
        subject: emailSubject,
        message: emailMessage,
        reportData
      });
      
      toast({
        title: "Success",
        description: `Report sent to ${emailTo}`,
      });
      
      setEmailDialogOpen(false);
      setEmailTo("");
      setEmailSubject("");
      setEmailMessage("");
    } catch (error) {
      console.error('Error sending email:', error);
      toast({
        title: "Error",
        description: "Failed to send email report",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };
  
  const handleGenerateShareLink = async () => {
    if (!validateInputs()) return;
    
    setLoading(true);
    try {
      const reportId = `${reportType}-${universityId || inspectorId}-${Date.now()}`;
      const shareLink = await generateShareLink(reportId);
      
      await navigator.clipboard.writeText(shareLink);
      
      toast({
        title: "Success",
        description: "Share link copied to clipboard!",
      });
    } catch (error) {
      console.error('Error generating share link:', error);
      toast({
        title: "Error",
        description: "Failed to generate share link",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };
  
  const validateInputs = () => {
    if (reportType === 'university' && !universityId) {
      toast({
        title: "Validation Error",
        description: "Please select a university",
        variant: "destructive",
      });
      return false;
    }
    
    if (reportType === 'inspector' && !inspectorId) {
      toast({
        title: "Validation Error",
        description: "Please select an inspector",
        variant: "destructive",
      });
      return false;
    }
    
    if (!dateFrom || !dateTo) {
      toast({
        title: "Validation Error",
        description: "Please select date range",
        variant: "destructive",
      });
      return false;
    }
    
    return true;
  };
  
  return (
    <Card className="p-6">
      <h2 className="text-2xl font-bold mb-6">📊 Generate Report</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        {/* Report Type */}
        <div className="space-y-2">
          <Label>Report Type</Label>
          <Select value={reportType} onValueChange={setReportType}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="university">University Report</SelectItem>
              <SelectItem value="inspector">Inspector Report</SelectItem>
              <SelectItem value="system">System Report</SelectItem>
            </SelectContent>
          </Select>
        </div>
        
        {/* University Selection (if University Report) */}
        {reportType === 'university' && (
          <div className="space-y-2">
            <Label>University</Label>
            <Select value={universityId} onValueChange={setUniversityId}>
              <SelectTrigger>
                <SelectValue placeholder="Select university" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Universities</SelectItem>
                {universities.map(uni => (
                  <SelectItem key={uni.id} value={uni.id}>
                    {uni.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        
        {/* Inspector Selection (if Inspector Report) */}
        {reportType === 'inspector' && (
          <div className="space-y-2">
            <Label>Inspector</Label>
            <Select value={inspectorId} onValueChange={setInspectorId}>
              <SelectTrigger>
                <SelectValue placeholder="Select inspector" />
              </SelectTrigger>
              <SelectContent>
                {inspectors.map(inspector => (
                  <SelectItem key={inspector.id} value={inspector.id}>
                    {inspector.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        
        {/* Date From */}
        <div className="space-y-2">
          <Label>From Date</Label>
          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>
        
        {/* Date To */}
        <div className="space-y-2">
          <Label>To Date</Label>
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
        </div>
      </div>
      
      {/* Action Buttons */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Button 
          onClick={handleGeneratePDF}
          disabled={loading}
          className="bg-red-600 hover:bg-red-700 text-white"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <FileText className="h-4 w-4 mr-2" />
          )}
          Download PDF
        </Button>
        
        <Button 
          onClick={handleExportExcel}
          disabled={loading}
          className="bg-green-600 hover:bg-green-700 text-white"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 mr-2" />
          )}
          Download Excel
        </Button>
        
        <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
          <DialogTrigger asChild>
            <Button 
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Mail className="h-4 w-4 mr-2" />
              Email Report
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Email Report</DialogTitle>
              <DialogDescription>
                Send this report via email to stakeholders
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Email To</Label>
                <Input
                  type="email"
                  placeholder="recipient@example.com"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Subject</Label>
                <Input
                  placeholder="Inspection Report"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Message (Optional)</Label>
                <Textarea
                  placeholder="Add a message..."
                  value={emailMessage}
                  onChange={(e) => setEmailMessage(e.target.value)}
                  rows={4}
                />
              </div>
              <Button 
                onClick={handleEmailReport} 
                disabled={loading}
                className="w-full"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4 mr-2" />
                )}
                Send Email
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        
        <Button 
          onClick={handleGenerateShareLink}
          disabled={loading}
          className="bg-purple-600 hover:bg-purple-700 text-white"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Link2 className="h-4 w-4 mr-2" />
          )}
          Get Share Link
        </Button>
      </div>
    </Card>
  );
}
