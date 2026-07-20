/**
 * TrainerGuard — gates the whole authed app.
 *
 *   loading                       -> spinner
 *   no session                    -> redirect to /login
 *   session but not is_trainer     -> "coaches only" screen with sign-out
 *   otherwise                     -> render the app (Outlet)
 */

import { Navigate, Outlet } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Spinner, Button, Card } from '../components/ui';

const TrainerGuard = () => {
  const { session, profile, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div style={{ height: '100vh' }}>
        <Spinner center size={32} />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (profile?.is_trainer !== true) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'var(--space-xl)',
        }}
      >
        <Card style={{ maxWidth: 440, textAlign: 'center' }}>
          <div
            className="stat-tile__icon"
            style={{
              margin: '0 auto var(--space-lg)',
              background: 'var(--color-danger-soft)',
              color: 'var(--color-danger)',
            }}
          >
            <ShieldAlert size={22} />
          </div>
          <h1 className="u-section-title" style={{ marginBottom: 'var(--space-sm)' }}>
            Пристапот е дозволен само за тренери
          </h1>
          <p className="u-muted" style={{ marginBottom: 'var(--space-xl)' }}>
            Овој профил нема тренерски привилегии. Најави се со тренерска сметка.
          </p>
          <Button variant="secondary" onClick={() => void signOut()}>
            Одјави се
          </Button>
        </Card>
      </div>
    );
  }

  return <Outlet />;
};

export default TrainerGuard;
