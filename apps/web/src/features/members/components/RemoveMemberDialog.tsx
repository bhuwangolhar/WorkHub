import type { Member } from '@workhub/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface RemoveMemberDialogProps {
  member: Member | null;
  onCancel: () => void;
  onConfirm: (member: Member) => void;
}

export function RemoveMemberDialog({ member, onCancel, onConfirm }: RemoveMemberDialogProps) {
  return (
    <Dialog
      open={member !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      {member && (
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {member.fullName}?</DialogTitle>
            <DialogDescription>
              They lose access to this organization. Their account is kept, and you can invite them
              again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => onConfirm(member)}>
              Remove member
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
