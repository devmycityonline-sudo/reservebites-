import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';

type SuccessScreenProps = {
  fullName: string;
  email: string;
};

const SuccessScreen = ({ fullName, email }: SuccessScreenProps) => (
  <div className="flex flex-col items-center py-6 text-center">
    <div className="mb-6">
      <div className="success-checkmark">
        <div className="success-checkmark-circle !border-green-500" />
        <div className="success-checkmark-stem !bg-green-500" />
        <div className="success-checkmark-kick !bg-green-500" />
      </div>
    </div>

    <h2 className="text-2xl font-bold text-foreground">Application Submitted!</h2>
    <p className="mt-3 text-base font-medium">Thank you, {fullName}! 🎉</p>
    <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
      We&apos;ll review your restaurant details and get back to you at{' '}
      <strong className="text-foreground">{email}</strong> within 24–48 hours.
    </p>

    <hr className="my-8 w-full border-border" />

    <h3 className="text-base font-semibold text-foreground">What happens next?</h3>
    <ol className="mt-4 w-full max-w-sm space-y-4 text-left text-sm text-muted-foreground">
      <li className="flex gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
          1
        </span>
        Our team reviews your documents (24–48 hrs)
      </li>
      <li className="flex gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
          2
        </span>
        You receive an approval email
      </li>
      <li className="flex gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
          3
        </span>
        Login and set up your menu &amp; dashboard
      </li>
    </ol>

    <Button asChild className="mt-8 w-full bg-primary hover:bg-primary/90 sm:w-auto sm:min-w-[200px]">
      <Link to="/">Back to Home</Link>
    </Button>
  </div>
);

export default SuccessScreen;
