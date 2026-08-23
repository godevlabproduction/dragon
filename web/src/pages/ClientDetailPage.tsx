/**
 * ClientDetailPage · the full coach view of one client.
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
  Activity,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  User,
} from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import {
  Card,
  Button,
  Badge,
  Chip,
  ConfirmDialog,
  Spinner,
  EmptyState,
  StatTile,
  Skeleton,
  useToast,
} from '../components/ui';
import { useClientAnalytics } from '../lib/analytics';
import {
  useClientDetail,
  assignProgram,
  removeClientProgram,
  assignMealPlan,
  unassignMealPlan,
  saveCoachNote,
  photoTypeLabel,
  MEASUREMENT_FIELDS,
  type ClientRow,
  type BodyMeasurementRow,
  type CurrentWeeklyPlan,
} from '../lib/clients';
import { PROGRAM_DAYS } from '../lib/programs';
import { safeImageSrc } from '../lib/safeUrl';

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

const GOAL_LABELS_MK: Record<string, string> = {
  lose_weight: 'Ослабување',
  build_muscle: 'Мускулна маса',
  endurance: 'Кондиција',
};

const EXPERIENCE_LABELS_MK: Record<string, string> = {
  beginner: 'Почетник',
  intermediate: 'Средно',
  advanced: 'Напредно',
};

const GENDER_LABELS_MK: Record<string, string> = {
  male: 'Маж',
  female: 'Жена',
};

/** Whole years from a YYYY-MM-DD birth date, null when missing/invalid. */
const ageFromBirthDate = (birthDate: string | null | undefined): number | null => {
  if (!birthDate) return null;
  const born = new Date(birthDate);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const beforeBirthday =
    now.getMonth() < born.getMonth() ||
    (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 && age < 130 ? age : null;
};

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

/**
 * One assigned program's card: day grid, its own coach note (each
 * concurrently-assigned plan keeps its own note), and a remove action.
 * Owns its note-editing state locally so several of these can coexist on
 * the page without a shared "selected plan" concept.
 */
const PlanCard = ({
  plan,
  busy,
  onRemove,
  onSaved,
}: {
  plan: CurrentWeeklyPlan;
  busy: boolean;
  onRemove: (plan: CurrentWeeklyPlan) => void;
  onSaved: () => void;
}) => {
  const toast = useToast();
  const [note, setNote] = useState(plan.coach_notes ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNote(plan.coach_notes ?? '');
  }, [plan.id, plan.coach_notes]);

  const handleSaveNote = async () => {
    setSaving(true);
    const result = await saveCoachNote(plan.id, note);
    setSaving(false);
    if (result.success) {
      toast.success('Забелешката е зачувана.');
      onSaved();
    } else {
      toast.error(result.error ?? 'Не успеа зачувувањето на забелешката.');
    }
  };

  return (
    <div
      className="u-col u-gap-md"
      style={{ padding: 14, borderRadius: 12, border: '1px solid var(--color-border)' }}
    >
      <div className="u-row u-between u-wrap u-gap-md" style={{ alignItems: 'center' }}>
        <div className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
          <ClipboardList size={18} style={{ color: 'var(--color-primary)' }} />
          <span style={{ fontWeight: 600 }}>{plan.program?.name ?? 'Програма'}</span>
        </div>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => onRemove(plan)}>
          {busy ? 'Се отстранува…' : 'Отстрани'}
        </Button>
      </div>

      <div className="u-row u-wrap u-gap-sm">
        {PROGRAM_DAYS.map(({ day, full, short }) => {
          const dayRow = plan.workout_days?.find((d) => d.day_number === day);
          const workoutName = dayRow?.workout?.name ?? null;
          return (
            <div
              key={day}
              className="u-col u-gap-xs"
              title={full}
              style={{
                flex: '1 1 90px',
                minWidth: 90,
                padding: '10px 8px',
                borderRadius: 10,
                border: '1px solid var(--color-border)',
                background: workoutName ? 'var(--color-primary-soft)' : 'var(--color-surface)',
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              <span className="u-muted" style={{ fontSize: 12, fontWeight: 600 }}>
                {short}
              </span>
              <span style={{ fontSize: 13, fontWeight: workoutName ? 600 : 400 }}>
                {workoutName ?? 'Одмор'}
              </span>
            </div>
          );
        })}
      </div>

      <div className="field">
        <label className="field__label">Забелешка за неделата</label>
        <textarea
          className="input"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Внеси забелешка за клиентот…"
        />
        <div className="u-row" style={{ marginTop: 8 }}>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSaveNote}
            disabled={saving || note === (plan.coach_notes ?? '')}
          >
            {saving ? 'Се зачувува…' : 'Зачувај забелешка'}
          </Button>
        </div>
      </div>
    </div>
  );
};

const ClientDetailPage = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const coachId = session?.user?.id;

  const { data, loading, error, refetch } = useClientDetail(id);
  const { analytics, loading: analyticsLoading } = useClientAnalytics(id);
  const {
    profile,
    currentPlans,
    programs,
    mealPlans,
    mealAssignment,
    compliance,
    progressEntries,
    measurements,
    photos,
    prs,
    recentWorkouts,
    nutritionLog,
  } = data;

  const toast = useToast();
  const [selectedProgram, setSelectedProgram] = useState('');
  const [selectedMeal, setSelectedMeal] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  /** Which recent workout row is expanded to its set-by-set drill-down. */
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  /** Selected date (YYYY-MM-DD) in the nutrition log strip. */
  const [selectedNutritionDate, setSelectedNutritionDate] = useState<string | null>(null);

  // Default the nutrition log selection to the most recent day with entries
  // (falling back to today), keeping the current pick if it's still in range.
  useEffect(() => {
    if (nutritionLog.length === 0) return;
    setSelectedNutritionDate((prev) => {
      if (prev && nutritionLog.some((d) => d.date === prev)) return prev;
      const withEntries = [...nutritionLog].reverse().find((d) => d.entries.length > 0);
      return (withEntries ?? nutritionLog[nutritionLog.length - 1]).date;
    });
  }, [nutritionLog]);

  const weightPoints = useMemo(
    () =>
      [...progressEntries]
        .reverse()
        .map((e) => ({ date: fmtDate(e.date), weight: e.weight_kg })),
    [progressEntries]
  );

  const analyticsWeightPoints = useMemo(
    () =>
      (analytics?.weightEntries ?? []).map((e) => ({ date: fmtDate(e.date), weight: e.weight_kg })),
    [analytics?.weightEntries]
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

  const selectedNutritionDay = useMemo(
    () => nutritionLog.find((d) => d.date === selectedNutritionDate) ?? null,
    [nutritionLog, selectedNutritionDate]
  );

  /* -------------------------- actions -------------------------- */

  const handleAssignProgram = async () => {
    if (!selectedProgram || !coachId) return;
    setBusy('program');
    setActionError(null);
    const result = await assignProgram(id, selectedProgram, coachId);
    setBusy(null);
    if (result.success) {
      setSelectedProgram('');
      await refetch();
    } else {
      setActionError(result.error ?? 'Не успеа доделувањето на програмата.');
    }
  };

  const handleRemoveProgram = (plan: CurrentWeeklyPlan) => {
    setConfirmState({
      message: `Отстрани ја програмата „${plan.program?.name ?? 'Програма'}“ од клиентот?`,
      confirmLabel: 'Отстрани',
      danger: true,
      onConfirm: () => void doRemoveProgram(plan),
    });
  };

  const doRemoveProgram = async (plan: CurrentWeeklyPlan) => {
    if (!plan.program_id) return;
    setBusy(`remove-${plan.id}`);
    const result = await removeClientProgram(id, plan.program_id);
    setBusy(null);
    if (result.success) {
      await refetch();
    } else {
      toast.error(result.error ?? 'Не успеа отстранувањето.');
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

      {/* Profile info */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <User size={18} style={{ color: 'var(--color-primary)' }} /> Профил
          </span>
        }
      >
        <div className="stat-grid">
          {[
            {
              label: 'Цел',
              value: profile.fitness_goal
                ? GOAL_LABELS_MK[profile.fitness_goal] ?? profile.fitness_goal
                : null,
            },
            {
              label: 'Искуство',
              value: profile.experience_level
                ? EXPERIENCE_LABELS_MK[profile.experience_level] ?? profile.experience_level
                : null,
            },
            {
              label: 'Пол',
              value: profile.gender ? GENDER_LABELS_MK[profile.gender] ?? profile.gender : null,
            },
            {
              label: 'Возраст',
              value: (() => {
                const age = ageFromBirthDate(profile.birth_date);
                return age !== null ? `${age} год.` : null;
              })(),
            },
          ].map((item) => (
            <div key={item.label} className="u-col" style={{ gap: 2 }}>
              <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                {item.label}
              </span>
              <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>
                {item.value ?? '-'}
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Analytics */}
      <section className="u-col u-gap-lg" aria-label="Аналитика">
        <h2 className="u-section-title">Аналитика</h2>

        <div className="stat-grid">
          <StatTile
            label="Тренинзи"
            value={analytics?.workouts30 ?? 0}
            hint="Последни 30 дена"
            loading={analyticsLoading}
            icon={<Activity size={20} />}
          />
          <StatTile
            label="Просечно неделно"
            value={fmtNum(analytics?.avgPerWeek ?? 0)}
            hint="Тренинзи неделно (8 недели)"
            loading={analyticsLoading}
            icon={<CalendarDays size={20} />}
          />
          <StatTile
            label="Тежина тренд"
            value={
              analytics?.latestWeight != null ? (
                <span className="u-row" style={{ gap: 6, alignItems: 'baseline' }}>
                  <span>{fmtNum(analytics.latestWeight)} кг</span>
                  {analytics.weightDelta30 != null && (
                    <span
                      style={{
                        fontSize: 'var(--fs-sm)',
                        fontWeight: 600,
                        color: 'var(--color-primary)',
                      }}
                    >
                      {analytics.weightDelta30 > 0 ? '+' : ''}
                      {fmtNum(analytics.weightDelta30)} кг
                    </span>
                  )}
                </span>
              ) : (
                '-'
              )
            }
            hint="Во однос на пред 30 дена"
            loading={analyticsLoading}
            icon={<Scale size={20} />}
          />
          <StatTile
            label="Активност во исхрана"
            value={`${analytics?.nutritionPct ?? 0}%`}
            hint="Денови со внес (14 дена)"
            loading={analyticsLoading}
            icon={<Utensils size={20} />}
          />
        </div>

        <Card title="Тренинзи неделно (последни 8 недели)">
          {analyticsLoading ? (
            <Skeleton variant="block" width="100%" height={220} />
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart
                  data={analytics?.weeklyCounts ?? []}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid stroke="var(--color-border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#94a3b8"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <YAxis
                    stroke="#94a3b8"
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                    allowDecimals={false}
                    width={32}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--color-primary-softer)' }}
                    contentStyle={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: 'var(--fs-sm)',
                    }}
                    formatter={(v: number) => [`${v} тренинзи`, 'Недела од']}
                  />
                  <Bar
                    dataKey="count"
                    fill="var(--color-primary)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Тежина (последни 90 дена)">
          {analyticsLoading ? (
            <Skeleton variant="block" width="100%" height={220} />
          ) : analyticsWeightPoints.length === 0 ? (
            <EmptyState compact title="Нема мерења на тежина во последните 90 дена." />
          ) : (
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <LineChart
                  data={analyticsWeightPoints}
                  margin={{ top: 8, right: 8, bottom: 0, left: -12 }}
                >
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
          )}
        </Card>
      </section>

      {/* Programs · a client can have several assigned at once */}
      <Card title="Програми">
        <div className="u-col u-gap-lg">
          {currentPlans.length === 0 ? (
            <span className="u-muted">Нема доделена програма</span>
          ) : (
            <div className="u-col u-gap-md">
              {currentPlans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  busy={busy === `remove-${plan.id}`}
                  onRemove={handleRemoveProgram}
                  onSaved={refetch}
                />
              ))}
            </div>
          )}

          <div className="u-row u-wrap u-gap-sm" style={{ alignItems: 'flex-end' }}>
            <div className="field u-grow" style={{ minWidth: 220 }}>
              <label className="field__label">Додели уште една програма</label>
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
              {busy === 'program' ? 'Се доделува…' : 'Додели'}
            </Button>
          </div>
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

      {/* Nutrition log */}
      <Card
        title={
          <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
            <Utensils size={18} style={{ color: 'var(--color-primary)' }} /> Исхрана
          </span>
        }
      >
        <div className="u-col u-gap-md">
          <div className="u-row u-gap-sm u-wrap" role="tablist" aria-label="Избери ден">
            {nutritionLog.map((day) => (
              <Chip
                key={day.date}
                selected={day.date === selectedNutritionDate}
                onClick={() => setSelectedNutritionDate(day.date)}
              >
                {fmtDate(day.date)}
              </Chip>
            ))}
          </div>

          {selectedNutritionDay && selectedNutritionDay.entries.length > 0 ? (
            <div className="u-col u-gap-md">
              <div className="stat-grid">
                <div className="u-col" style={{ gap: 2 }}>
                  <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    Калории
                  </span>
                  <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>
                    {Math.round(selectedNutritionDay.totals.calories)} кал
                  </span>
                </div>
                <div className="u-col" style={{ gap: 2 }}>
                  <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    Протеини
                  </span>
                  <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>
                    {fmtNum(selectedNutritionDay.totals.protein_g)} г
                  </span>
                </div>
                <div className="u-col" style={{ gap: 2 }}>
                  <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    Јаглехидрати
                  </span>
                  <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>
                    {fmtNum(selectedNutritionDay.totals.carbs_g)} г
                  </span>
                </div>
                <div className="u-col" style={{ gap: 2 }}>
                  <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                    Масти
                  </span>
                  <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>
                    {fmtNum(selectedNutritionDay.totals.fat_g)} г
                  </span>
                </div>
              </div>

              <div className="u-col">
                {selectedNutritionDay.entries.map((entry, i) => (
                  <div
                    key={entry.id}
                    className="u-row u-between u-wrap u-gap-sm"
                    style={{
                      padding: '10px 0',
                      borderTop: i === 0 ? 'none' : '1px solid var(--color-border)',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{entry.name}</span>
                    <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--color-text-muted)' }}>
                      {Math.round(entry.calories)} кал · Б {fmtNum(entry.protein_g ?? 0)} · Ј{' '}
                      {fmtNum(entry.carbs_g ?? 0)} · М {fmtNum(entry.fat_g ?? 0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState compact title="Нема запишана исхрана за овој ден." />
          )}
        </div>
      </Card>

      {/* Progress · weight */}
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

      {/* Progress · measurements */}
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

      {/* Progress · photos */}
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
                {safeImageSrc(photo.signedUrl) ? (
                  <img
                    src={safeImageSrc(photo.signedUrl)!}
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

      {/* Progress · PRs */}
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
            {recentWorkouts.map((w, i) => {
              const expanded = expandedLogId === w.id;
              return (
                <div
                  key={w.id}
                  style={{ borderTop: i === 0 ? 'none' : '1px solid var(--color-border)' }}
                >
                  <button
                    type="button"
                    className="u-row u-between"
                    aria-expanded={expanded}
                    onClick={() => setExpandedLogId(expanded ? null : w.id)}
                    style={{
                      width: '100%',
                      padding: '10px 0',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      font: 'inherit',
                      color: 'inherit',
                      alignItems: 'center',
                    }}
                  >
                    <div className="u-col" style={{ gap: 2 }}>
                      <span style={{ fontWeight: 600 }}>{w.workoutName}</span>
                      <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-subtle)' }}>
                        {fmtDateFull(w.completedAt)}
                      </span>
                    </div>
                    <span className="u-row u-gap-sm" style={{ alignItems: 'center' }}>
                      <span className="u-muted">{w.totalSets} сетови</span>
                      {expanded ? (
                        <ChevronUp size={16} style={{ color: 'var(--color-text-muted)' }} />
                      ) : (
                        <ChevronDown size={16} style={{ color: 'var(--color-text-muted)' }} />
                      )}
                    </span>
                  </button>

                  {expanded && (
                    <div className="u-col u-gap-sm" style={{ padding: '0 0 12px' }}>
                      {w.exercises.length === 0 ? (
                        <span className="u-muted" style={{ fontSize: 'var(--fs-sm)' }}>
                          Нема забележани вежби за овој тренинг.
                        </span>
                      ) : (
                        w.exercises.map((ex, exIdx) => (
                          <div
                            key={`${w.id}-${exIdx}`}
                            className="u-row u-between u-wrap u-gap-sm"
                            style={{
                              padding: '8px 12px',
                              borderRadius: 'var(--radius-md)',
                              background: 'var(--color-surface-alt)',
                              border: '1px solid var(--color-border)',
                              alignItems: 'baseline',
                            }}
                          >
                            <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>
                              {ex.name}
                            </span>
                            <span
                              style={{
                                fontSize: 'var(--fs-sm)',
                                color: 'var(--color-text-muted)',
                              }}
                            >
                              {ex.sets.length === 0
                                ? 'Нема сетови'
                                : ex.sets
                                    .map((s) => `${fmtNum(s.weight_kg, 1)} кг × ${s.reps}`)
                                    .join(' · ')}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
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
