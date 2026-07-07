import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useMutation } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Headset, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { SUPPORT_TICKET_CATEGORIES, type SupportTicketCategory } from '@/lib/supportTicketCategories';
import { customerSupportApi } from '@/services/customerSupportApi';

export type OrderSupportContext = {
  id: number;
  order_number: string;
  restaurant_name: string;
  total_amount: string;
};

type OrderSupportDialogProps = {
  order: OrderSupportContext;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (ticketId: number) => void;
};

const OrderSupportDialog = ({ order, open, onOpenChange, onCreated }: OrderSupportDialogProps) => {
  const [category, setCategory] = useState<SupportTicketCategory>('wrong_missing_items');
  const [description, setDescription] = useState('');

  const createTicket = useMutation({
    mutationFn: () =>
      customerSupportApi.create({
        order_id: order.id,
        category,
        description: description.trim(),
      }),
    onSuccess: (response) => {
      toast.success('Support request submitted');
      setDescription('');
      onOpenChange(false);
      onCreated?.(response.data.id);
    },
    onError: (error: unknown) => {
      let message = 'Could not submit support request.';
      if (isAxiosError(error)) {
        const data = error.response?.data as Record<string, unknown> | string | undefined;
        if (typeof data === 'string' && data.trim()) message = data;
        else if (data && typeof data === 'object') {
          if (typeof data.detail === 'string') message = data.detail;
          else if (Array.isArray(data.non_field_errors) && data.non_field_errors[0]) {
            message = String(data.non_field_errors[0]);
          }
        }
      }
      toast.error(message);
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Headset className="h-5 w-5 text-[#f05a28]" />
            Need help with this order?
          </DialogTitle>
          <DialogDescription>
            Tell us what went wrong. We will attach your order details automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border bg-orange-50/50 p-3 text-sm">
          <p className="font-medium text-gray-900">{order.restaurant_name}</p>
          <p className="text-gray-600">Order #{order.order_number}</p>
          <p className="text-gray-600">Total: ₹{parseFloat(order.total_amount || '0').toFixed(0)}</p>
        </div>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label>Issue type</Label>
            <Select value={category} onValueChange={(value) => setCategory(value as SupportTicketCategory)}>
              <SelectTrigger>
                <SelectValue placeholder="Select issue type" />
              </SelectTrigger>
              <SelectContent>
                {SUPPORT_TICKET_CATEGORIES.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="support-description">Describe the issue</Label>
            <Textarea
              id="support-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share what happened so our team can help quickly."
              rows={4}
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" asChild>
            <Link to="/support-tickets">My support tickets</Link>
          </Button>
          <Button
            className="bg-[#f05a28] hover:bg-[#d94f21]"
            disabled={description.trim().length < 10 || createTicket.isPending}
            onClick={() => void createTicket.mutateAsync()}
          >
            {createTicket.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Submit request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default OrderSupportDialog;
