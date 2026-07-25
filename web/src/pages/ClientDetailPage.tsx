/**
 * ClientDetailPage — the full coach view of one client.
 *
 * Sections: header + message button, current program (assign/replace + coach
 * note), meal plan (assign/replace + weekly compliance), progress (weight
 * chart, measurement deltas, photo grid, PRs), and recent workouts.
 */

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  MessageCircle,
  ClipboardList,
  Utensils,
  Scale,
  Ruler,
  Camera,
  Trophy,
  Dumbbell,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { Card, Button, Badge, ConfirmDialog, Spinner, EmptyState, useToast } from '../components/ui';
import {
  useClientDetail,
  assignProgram,
  assignMealPlan,
  unassignMealPlan,
  saveCoachNote,
  photoTypeLabel,
  MEASUREMENT_FIELDS,
  type ClientRow,
  type BodyMeasurementRow,
} from '../lib/clients';

const displayName = (c: ClientRow | null): string =>
  c ? c.full_name?.trim() || c.username : 'Клиент';

const fmtDate = (iso: string): string => {
  const d = new Date(iso);
  return d.toLocaleDateString('mk-MK', { day: 'numeric', month: 'short' });
};

const fmtDateFull = (iso: string): string => {
  const d = new Date(iso);
  return d.toLocaleDateString('mk-MK', { day: 'numeric', month: 'long', year: 'numeric' });
};

const fmtNum = (value: number, digits = 1): string =>
  value.toFixed(digits).replace('.', ',');

const measurementDelta = (
  field: keyof BodyMeasurementRow,
  latest: BodyMeasurementRow | undefined,
  prev: BodyMeasurementRow | undefined
): { value: number | null; delta: number | null } => {
  const latestVal = latest ? (latest[field] as number | null) : null;
  const prevVal = prev ? (prev[field] as number | null) : null;
  const delta =
    latestVal !== null && prevVal !== null && latestVal !== undefined && prevVal !== undefined
      ? latestVal - prevVal
      : null;
  return { value: latestVal, delta };
};

const ClientDetailPage = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const coachId = session?.user?.id;

  const { data, loading, error, refetch } = useClientDetail(id);
  const {
    profile,
    currentPlan,
    programs,
    mealPlans,
    mealAssignment,
    compliance,
    progressEntries,
    measurements,
    photos,
    prs,
    recentWorkouts,
  } = data;

  const toast = useToast();
  const [selectedProgram, setSelectedProgram] = useState('');
  const [selectedMeal, setSelectedMeal] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // Keep the note textarea in sync when the plan (re)loads.
  useEffect(() => {
    setNote(currentPlan?.coach_notes ?? '');
  }, [currentPlan?.id, currentPlan?.coach_notes]);

  const weightPoints = useMemo(
    () =>
      [...progressEntries]
        .reverse()
        .map((e) => ({ date: fmtDate(e.date), weight: e.weight_kg })),
    [progressEntries]
  );

  const latestWeight = progressEntries[0] ?? null;
  const prevWeight = progressEntries[1] ?? null;
  const weightDelta =
    latestWeight && prevWeight ? latestWeight.weight_kg - prevWeight.weight_kg : null;

  const latestMeasurement = measurements[0];
  const prevMeasurement = measurements[1];

  const sortedPrs = useMemo(
    () => [...prs].sort((a, b) => new Date(b.achieved_at).getTime() - new Date(a.achieved_at).getTime()),
    [prs]
  );

  /* -------------------------- actions -------------------------- */

  const doAssignProgram = async () => {
    if (!selectedProgram || !coachId) return;
    setBusy('program');
    setActionError(null);
    const result = await assignProgram(id, selectedProgram, coachId, currentPlan?.id);
    setBusy(null);
    if (result.success) {
      setSelectedProgram('');
      await refetch();
    } else {
      setActionError(result.error ?? 'Не успеа доделувањето на програмата.');
    }
  };

  const handleAssignProgram = () => {
    if (!selectedProgram || !coachId) return;
    if (currentPlan) {
      setConfirmState({
        message: 'Клиентот веќе има план за оваа недела. Замени го?',
        confirmLabel: 'Замени',
        danger: false,
        onConfirm: () => void doAssignProgram(),
      });
      return;
    }
    void doAssignProgram();
  };

  const handleSaveNote = async () => {
    if (!currentPlan) return;
    setBusy('note');
    setActionError(null);
    const result = await saveCoachNote(currentPlan.id, note);
    setBusy(null);
    if (result.success) {
      toast.success('Забелешката е зачувана.');
      await refetch();
    } else {
      setActionError(result.error ?? 'Не успеа зачувувањето на забелешката.');
    }
  };

  const doAssignMeal = async () => {
    if (!selectedMeal || !coachId) return;
    setBusy('meal');
    setActionError(null);
    const result = await assignMealPlan(selectedMeal, id, coachId);
    setBusy(null);
    if (result.success) {
      setSelectedMeal('');
      await refetch();
    } else {
      setActionError(result.error ?? 'Не успеа доделувањето на планот за исхрана.');
    }
  };

  const handleAssignMeal = () => {
    if (!selectedMeal || !coachId) return;
    if (mealAssignment) {
      setConfirmState({
        message: 'Клиентот веќе има план за исхрана. Замени го?',
        confirmLabel: 'Замени',
        danger: false,
        onConfirm: () => void doAssignMeal(),
      });
      return;
    }
    void doAssignMeal();
  };

  const doUnassignMeal = async () => {
    if (!mealAssignment) return;
    setBusy('meal');
    setActionError(null);
    const result = await unassignMealPlan(id);
    setBusy(null);
    if (result.success) {
      await refetch();
    } else {
      setActionError(result.error ?? 'Не успеа отстранувањето на планот.');
    }
  };

  const handleUnassignMeal = () => {
    if (!mealAssignment) return;
    setConfirmState({
      message: 'Отстрани го планот за исхрана од клиентот?',
      confirmLabel: 'Отстрани',
      onConfirm: () => void doUnassignMeal(),
    });
  };

  /* -------------------------- render -------------------------- */

  if (loading) {
    return (
      <div className="page">
        <Spinner center label="Се вчитува клиентот" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="page">
        <Card>
          <EmptyState
            title="Клиентот не е достапен"
            description={error ?? 'Клиентот не постои или немаш пристап.'}
            action={
              <Button variant="secondary" leftIcon={<ArrowLeft size={16} />} onClick={() => navigate('/clients')}>
                Назад кон клиенти
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="page">
      {/* Header */}
      <div className="page-head u-row u-between u-wrap" style={{ alignItems: 'center' }}>
        <div className="u-row u-gap-md" style={{ alignItems: 'center' }}>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeft size={18} />}
            onClick={() => navigate('/clients')}
            aria-label="Назад"
          >
            Назад
          </Button>
          <div className="u-col" style={{ gap: 2 }}>
            <h1 className="u-page-title">{displayName(profile)}</h1>
            <p className="u-muted">{profile.email || profile.username}</p>
          </div>
        </div>
        <Button
          leftIcon={<MessageCircle size={16} />}
          onClick={() => navigate(`/messages?client=${id}`)}
        >
          Прати порака
        </Button>
      </div>

      {actionError && (
        <Card>
          <p style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-sm)' }}>{actionError}</p>
        </Card>
      )}

      {/* Program */}
      <Card title="Програма за оваа недела">
        <div className="u-col u-gap-lg">
          <div className="u-row u-between u-wrap u-gap-md" style={{ alignItems: 'center' }}>
            <div className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
              <ClipboardList size={18} style={{ color: 'var(--color-primary)' }} />
              {currentPlan ? (
                <span style={{ fontWeight: 600 }}>{currentPlan.program?.name ?? 'Програма'}</span>
              ) : (
                <span className="u-muted">Нема доделена програма</span>
              )}
            </div>
          </div>

          <div className="u-row u-wrap u-gap-sm" style={{ alignItems: 'flex-end' }}>
            <div className="field u-grow" style={{ minWidth: 220 }}>
              <label className="field__label">
                {currentPlan ? 'Замени со програма' : 'Додели програма'}
              </label>
              <select
                className="input"
                value={selectedProgram}
                onChange={(e) => setSelectedProgram(e.target.value)}
              >
                <option value="">Избери програма…</option>
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.duration_weeks} нед · {p.days_per_week}x
                  </option>
                ))}
              </select>
            </div>
            <Button onClick={handleAssignProgram} disabled={!selectedProgram || busy === 'program'}>
              {busy === 'program' ? 'Се доделува…' : currentPlan ? 'Замени' : 'Додели'}
            </Button>
          </div>

          {currentPlan && (
            <div className="field">
              <label className="field__label">Забелешка за неделата</label>
              <textarea
                className="input"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Внеси забелешка за клиентот…"
              />
              <div className="u-row" style={{ marginTop: 8 }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleSaveNote}
                  disabled={busy === 'note' || note === (currentPlan.coach_notes ?? '')}
                >
                  {busy === 'note' ? 'Се зачувува…' : 'Зачувај забелешка'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Meal plan */}
      <Card title="План за исхрана">
        <div className="u-col u-gap-lg">
          <div className="u-row u-between u-wrap u-gap-md" style={{ alignItems: 'center' }}>
            <div className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
              <Utensils size={18} style={{ color: 'var(--color-primary)' }} />
              {mealAssignment ? (
                <span style={{ fontWeight: 600 }}>{mealAssignment.meal_plan?.name ?? 'План'}</span>
              ) : (
                <span className="u-muted">Нема доделен план</span>
              )}
            </div>
            {mealAssignment && compliance && (
              <Badge tone={compliance.eaten >= compliance.planned && compliance.planned > 0 ? 'success' : 'neutral'}>
                Оваа недела: {compliance.eaten}/{compliance.planned} оброци
              </Badge>
            )}
          </div>

          <div className="u-row u-wrap u-gap-sm" style={{ alignItems: 'flex-end' }}>
            <div className="field u-grow" style={{ minWidth: 220 }}>
              <label className="field__label">
                {mealAssignment ? 'Замени со план' : 'Додели план за исхрана'}
              </label>
              <select
                className="input"
                value={selectedMeal}
                onChange={(e) => setSelectedMeal(e.target.value)}
              >
                <option value="">Избери план…</option>
                {mealPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <Button onClick={handleAssignMeal} disabled={!selectedMeal || busy === 'meal'}>
              {busy === 'meal' ? 'Се доделува…' : mealAssignment ? 'Замени' : 'Додели'}
            </Button>
            {mealAssignment && (
              <Button variant="secondary" onClick={handleUnassignMeal} disabled={busy === 'meal'}>
                Отстрани
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Progress — weight */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <Scale size={18} style={{ color: 'var(--color-primary)' }} /> Тежина
          </span>
        }
      >
        {latestWeight ? (
          <div className="u-col u-gap-md">
            <div style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer>
                <LineChart data={weightPoints} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }} />
                  <YAxis
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }}
                    width={44}
                    unit=" кг"
                  />
                  <Tooltip formatter={(v: number) => [`${fmtNum(v)} кг`, 'Тежина']} />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="u-row u-gap-sm" style={{ alignItems: 'baseline' }}>
              <span style={{ fontSize: 'var(--fs-xl)', fontWeight: 700 }}>
                {fmtNum(latestWeight.weight_kg)} кг
              </span>
              {weightDelta !== null && (
                <span
                  style={{
                    fontSize: 'var(--fs-sm)',
                    color: weightDelta > 0 ? 'var(--color-warning)' : 'var(--color-success)',
                  }}
                >
                  {weightDelta > 0 ? '+' : ''}
                  {fmtNum(weightDelta)} кг
                </span>
              )}
            </div>
          </div>
        ) : (
          <EmptyState compact title="Нема мерења на тежина." />
        )}
      </Card>

      {/* Progress — measurements */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <Ruler size={18} style={{ color: 'var(--color-primary)' }} /> Мерења
          </span>
        }
      >
        {latestMeasurement ? (
          <div className="stat-grid">
            {MEASUREMENT_FIELDS.map((f) => {
              const { value, delta } = measurementDelta(f.key, latestMeasurement, prevMeasurement);
              if (value === null) return null;
              return (
                <div key={f.key} className="u-col" style={{ gap: 2 }}>
                  <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    {f.label}
                  </span>
                  <span className="u-row u-gap-sm" style={{ alignItems: 'baseline' }}>
                    <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>{fmtNum(value)} см</span>
                    {delta !== null && delta !== 0 && (
                      <span
                        style={{
                          fontSize: 'var(--fs-xs)',
                          color: delta > 0 ? 'var(--color-warning)' : 'var(--color-success)',
                        }}
                      >
                        {delta > 0 ? '+' : ''}
                        {fmtNum(delta)}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState compact title="Нема внесени мерења." />
        )}
      </Card>

      {/* Progress — photos */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <Camera size={18} style={{ color: 'var(--color-primary)' }} /> Фотографии
          </span>
        }
      >
        {photos.length === 0 ? (
          <EmptyState compact title="Нема фотографии." />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: 'var(--space-md)',
            }}
          >
            {photos.map((photo) => (
              <div
                key={photo.id}
                style={{
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-surface-alt)',
                }}
              >
                {photo.signedUrl ? (
                  <img
                    src={photo.signedUrl}
                    alt={photoTypeLabel(photo.photo_type)}
                    style={{ width: '100%', aspectRatio: '3 / 4', objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  <div
                    style={{
                      aspectRatio: '3 / 4',
                      display: 'grid',
                      placeItems: 'center',
                      color: 'var(--color-text-subtle)',
                      fontSize: 'var(--fs-xs)',
                    }}
                  >
                    Недостапна
                  </div>
                )}
                <div className="u-col" style={{ padding: '6px 8px', gap: 0 }}>
                  <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 600 }}>
                    {photoTypeLabel(photo.photo_type)}
                  </span>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-subtle)' }}>
                    {fmtDateFull(photo.taken_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Progress — PRs */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <Trophy size={18} style={{ color: 'var(--color-primary)' }} /> Рекорди
          </span>
        }
      >
        {sortedPrs.length === 0 ? (
          <EmptyState compact title="Нема рекорди." />
        ) : (
          <div className="u-col">
            {sortedPrs.map((pr, i) => (
              <div
                key={pr.exercise_id}
                className="u-row u-between"
                style={{
                  padding: '10px 0',
                  borderTop: i === 0 ? 'none' : '1px solid var(--color-border)',
                }}
              >
                <div className="u-col" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 600 }}>{pr.exercise_name}</span>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-subtle)' }}>
                    {fmtDateFull(pr.achieved_at)}
                  </span>
                </div>
                <span style={{ fontWeight: 600, color: 'var(--color-primary)' }}>
                  {fmtNum(pr.best_weight_kg)} кг × {pr.best_reps}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent workouts */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <Dumbbell size={18} style={{ color: 'var(--color-primary)' }} /> Последни тренинзи
          </span>
        }
      >
        {recentWorkouts.length === 0 ? (
          <EmptyState compact title="Нема тренинзи." />
        ) : (
          <div className="u-col">
            {recentWorkouts.map((w, i) => (
              <div
                key={w.id}
                className="u-row u-between"
                style={{
                  padding: '10px 0',
                  borderTop: i === 0 ? 'none' : '1px solid var(--color-border)',
                }}
              >
                <div className="u-col" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 600 }}>{w.workoutName}</span>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-subtle)' }}>
                    {fmtDateFull(w.completedAt)}
                  </span>
                </div>
                <span className="u-muted">{Math.round(w.totalKg)} кг</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmState != null}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        danger={confirmState?.danger ?? true}
        onConfirm={() => {
          const c = confirmState;
          setConfirmState(null);
          c?.onConfirm();
        }}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
};

export default ClientDetailPage;
