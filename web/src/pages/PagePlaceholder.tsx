/**
 * PagePlaceholder — temporary stub for nav areas not yet built.
 * Later phases replace each route with a real page component.
 */

import { Hammer } from 'lucide-react';
import { EmptyState } from '../components/ui';

export interface PagePlaceholderProps {
  title: string;
}

const PagePlaceholder = ({ title }: PagePlaceholderProps) => {
  return (
    <div className="page">
      <div className="page-head">
        <h1 className="u-page-title">{title}</h1>
      </div>
      <EmptyState
        icon={<Hammer size={24} />}
        title="Се гради…"
        description="Оваа секција ќе биде достапна во следната фаза од развојот."
      />
    </div>
  );
};

export default PagePlaceholder;
