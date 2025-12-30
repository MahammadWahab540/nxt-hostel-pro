import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';

interface NotificationOptions {
  universityId?: string; // For filtering by specific university
  inspectorId?: string;  // For filtering by specific inspector
}

export function useCriticalIssueNotifications(options: NotificationOptions = {}) {
  const { user, userRole } = useAuth();

  useEffect(() => {
    if (!user) return;

    // Subscribe to new critical issues
    const channel = supabase
      .channel('critical-issues-notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'issues',
          filter: 'severity=eq.critical',
        },
        async (payload) => {
          const newIssue = payload.new as any;

          // Fetch related data for the notification
          const { data: inspection } = await supabase
            .from('inspections')
            .select(`
              *,
              rooms!inner(
                room_number,
                universities!inner(
                  id,
                  name
                )
              )
            `)
            .eq('id', newIssue.inspection_id)
            .single();

          if (!inspection) return;

          const universityId = inspection.rooms?.universities?.id;
          const universityName = inspection.rooms?.universities?.name;
          const roomNumber = inspection.rooms?.room_number;

          // Role-based filtering
          let shouldNotify = false;

          switch (userRole) {
            case 'inspector':
              // Only notify if it's their inspection
              shouldNotify = inspection.inspector_id === user.id;
              break;

            case 'university_admin':
              // Only notify if it's their university
              shouldNotify = 
                options.universityId ? universityId === options.universityId : true;
              break;

            case 'manager':
            case 'super_admin':
              // Notify for all critical issues
              shouldNotify = true;
              break;

            default:
              shouldNotify = false;
          }

          // Apply additional filters
          if (options.universityId && universityId !== options.universityId) {
            shouldNotify = false;
          }

          if (options.inspectorId && inspection.inspector_id !== options.inspectorId) {
            shouldNotify = false;
          }

          if (shouldNotify) {
            toast.error(
              `🚨 Critical Issue Found`,
              {
                description: `${newIssue.title} in Room ${roomNumber} at ${universityName}`,
                duration: 8000,
                action: {
                  label: 'View',
                  onClick: () => {
                    // Navigate based on role
                    if (userRole === 'inspector') {
                      window.location.href = `/inspector/inspection/${newIssue.inspection_id}`;
                    } else if (userRole === 'university_admin') {
                      window.location.href = `/university/dashboard`;
                    } else {
                      window.location.href = `/admin/dashboard`;
                    }
                  },
                },
              }
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, userRole, options.universityId, options.inspectorId]);
}
