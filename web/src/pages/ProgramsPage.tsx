/**
 * ProgramsPage · Programs library + weekly drag-and-drop workout builder.
 *
 * Left: program list (create / rename / delete / duplicate).
 * Right: for the selected program, an exercises sidebar (search + muscle-group
 * filter, each row draggable) beside a 7-day weekly grid (Понеделник…Недела).
 * Each day column is a single droppable cell. Dropping an exercise onto a day
 * lazily creates that day's workout (day_number 1..7) and appends the exercise
 * with default sets/reps; sets & reps are edited inline and saved on blur.
 *
 * Mirrors the meal-plan builder's clean, data-dense grid + sidebar feel.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  CopyPlus,
  Dumbbell,
  GripVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  Input,
  Modal,
  Select,
  Skeleton,
  Spinner,
  useToast,
} from '../components/ui';
import {
  PROGRAM_DAYS,
  addExerciseToDay,
  createProgram,
  deleteProgram,
  duplicateProgram,
  getWeeklyWorkouts,
  listExercises,
  listPrograms,
  duplicateWorkout,
  removeWorkoutExercise,
  reorderWorkoutExercises,
  setWorkoutDays,
  updateProgram,
  updateWorkout,
  updateWorkoutExercise,
  deleteWorkout,
  isProgramAssigned,
  followGeneralValues,
  type Difficulty,
  type Exercise,
  type NewProgramInput,
  type Program,
  type WorkoutExercise,
  type WorkoutWithExercises,
} from '../lib/programs';
import './ProgramsPage.css';

const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'beginner', label: 'Почетник' },
  { value: 'intermediate', label: 'Средно' },
  { value: 'advanced', label: 'Напредно' },
];
const difficultyLabel = (v: Difficulty) =>
  DIFFICULTIES.find((d) => d.value === v)?.label ?? v;

const toInt = (v: string) => Number(v.trim().replace(',', '.'));

// -------------------- Program create/edit modal --------------------

interface ProgramFormState {
  name: string;
  description: string;
  weeks: string;
  daysPerWeek: string;
  difficulty: Difficulty;
  isStarter: boolean;
}
const emptyProgramForm: ProgramFormState = {
  name: '',
  description: '',
  weeks: '8',
  daysPerWeek: '3',
  difficulty: 'intermediate',
  isStarter: false,
};

function ProgramModal({
  open,
  editing,
  onClose,
  onSaved,
  createdBy,
}: {
  open: boolean;
  editing: Program | null;
  onClose: () => void;
  onSaved: (program?: Program) => void;
  createdBy: string;
}) {
  const [form, setForm] = useState<ProgramFormState>(emptyProgramForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      editing
        ? {
            name: editing.name,
            description: editing.description ?? '',
            weeks: String(editing.duration_weeks),
            daysPerWeek: String(editing.days_per_week),
            difficulty: editing.difficulty,
            isStarter: editing.is_starter,
          }
        : emptyProgramForm,
    );
  }, [open, editing]);

  const submit = async () => {
    const name = form.name.trim();
    const weeks = toInt(form.weeks);
    const days = toInt(form.daysPerWeek);
    if (!name) return setError('Внесете име на програмата.');
    if (!Number.isInteger(weeks) || weeks < 1) return setError('Внесете важечки број на недели.');
    if (!Number.isInteger(days) || days < 1 || days > 7)
      return setError('Дена во недела мора да е број од 1 до 7.');

    setError(null);
    setSaving(true);
    const payload: NewProgramInput = {
      name,
      description: form.description,
      duration_weeks: weeks,
      days_per_week: days,
      difficulty: form.difficulty,
      is_starter: form.isStarter,
    };
    if (editing) {
      const res = await updateProgram(editing.id, payload);
      setSaving(false);
      if (!res.success) return setError(res.error ?? 'Неуспешно зачувување.');
      onSaved(undefined);
    } else {
      const res = await createProgram(payload, createdBy);
      setSaving(false);
      if (!res.success) return setError(res.error ?? 'Неуспешно зачувување.');
      onSaved(res.program);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Измени програма' : 'Нова програма'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Откажи
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Се зачувува…' : 'Зачувај'}
          </Button>
        </>
      }
    >
      <div className="pb-form-stack">
        <Field
          label="Име"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          placeholder="пр. Сила за почетници"
        />
        <Field
          label="Опис"
          value={form.description}
          onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          placeholder="Краток опис…"
        />
        <div className="pb-form-row">
          <Field
            label="Недели"
            value={form.weeks}
            inputMode="numeric"
            onChange={(e) => setForm((f) => ({ ...f, weeks: e.target.value }))}
          />
          <Field
            label="Дена во недела"
            value={form.daysPerWeek}
            inputMode="numeric"
            onChange={(e) => setForm((f) => ({ ...f, daysPerWeek: e.target.value }))}
          />
        </div>
        <div>
          <div className="field__label" style={{ marginBottom: 6 }}>
            Тежина
          </div>
          <div className="pb-chiprow">
            {DIFFICULTIES.map((d) => (
              <Chip
                key={d.value}
                selected={form.difficulty === d.value}
                onClick={() => setForm((f) => ({ ...f, difficulty: d.value }))}
              >
                {d.label}
              </Chip>
            ))}
          </div>
        </div>
        <label className="pb-check">
          <input
            type="checkbox"
            checked={form.isStarter}
            onChange={(e) => setForm((f) => ({ ...f, isStarter: e.target.checked }))}
          />
          Почетна програма (за бесплатни корисници)
        </label>
        {error && <div className="pb-form-err">{error}</div>}
      </div>
    </Modal>
  );
}

// -------------------- Exercise picker modal (per day) --------------------

function ExercisePickerModal({
  open,
  dayLabel,
  exercises,
  onClose,
  onPick,
}: {
  open: boolean;
  dayLabel: string;
  exercises: Exercise[];
  onClose: () => void;
  onPick: (exercise: Exercise) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return exercises.slice(0, 60);
    return exercises.filter((e) => e.name_mk.toLowerCase().includes(q)).slice(0, 60);
  }, [query, exercises]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Додади вежба · ${dayLabel}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Затвори
        </Button>
      }
    >
      <div className="pb-form-stack">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Пребарај вежба…"
          autoFocus
        />
        <div className="pb-picker">
          {filtered.length === 0 ? (
            <EmptyState compact title="Нема пронајдени вежби." />
          ) : (
            filtered.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className="pb-picker__row"
                onClick={() => onPick(ex)}
              >
                <div>{ex.name_mk}</div>
                <div className="pb-picker__meta">
                  {ex.muscle_groups?.length
                    ? ex.muscle_groups.join(', ')
                    : difficultyLabel(ex.difficulty)}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}

// -------------------- Workout days modal (multi-day placement) --------------------

/**
 * Lets the coach place the SAME workout on additional days of the week
 * (e.g. Грб/Бицепс run twice a week) instead of duplicating it. Toggling a
 * day already owned by another workout bumps that workout off the day
 * first, mirroring the mobile day-picker's collision handling.
 */
function WorkoutDaysModal({
  open,
  workout,
  workoutByDay,
  onClose,
  onToggle,
}: {
  open: boolean;
  workout: WorkoutWithExercises | null;
  workoutByDay: Map<number, WorkoutWithExercises>;
  onClose: () => void;
  onToggle: (dayNumber: number) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={workout ? `Денови · ${workout.name}` : 'Денови'}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Затвори
        </Button>
      }
    >
      <div className="pb-days-list">
        {PROGRAM_DAYS.map((d) => {
          const owner = workoutByDay.get(d.day);
          const isThis = owner?.id === workout?.id;
          const ownedByOther = owner && !isThis;
          return (
            <button
              key={d.day}
              type="button"
              className={`pb-days-row${isThis ? ' pb-days-row--active' : ''}`}
              onClick={() => onToggle(d.day)}
            >
              <span>{d.full}</span>
              {isThis ? (
                <span className="pb-days-row__tag pb-days-row__tag--active">Избрано</span>
              ) : ownedByOther ? (
                <span className="pb-days-row__tag">{owner!.name}</span>
              ) : (
                <span className="pb-days-row__tag">Слободно</span>
              )}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

// -------------------- Rename workout modal --------------------

function RenameWorkoutModal({
  open,
  workout,
  saving,
  onClose,
  onSave,
}: {
  open: boolean;
  workout: WorkoutWithExercises | null;
  saving: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState('');

  useEffect(() => {
    if (open) setName(workout?.name ?? '');
  }, [open, workout]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Преименувај тренинг"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Откажи
          </Button>
          <Button onClick={() => onSave(name)} disabled={saving || !name.trim()}>
            {saving ? 'Се зачувува…' : 'Зачувај'}
          </Button>
        </>
      }
    >
      <Field label="Име" value={name} onChange={(e) => setName(e.target.value)} placeholder="пр. Грб и бицепс" />
    </Modal>
  );
}

// -------------------- Draggable exercise (sidebar) --------------------

function DraggableExercise({ exercise }: { exercise: Exercise }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `ex-${exercise.id}`,
    data: { exercise },
  });
  return (
    <div
      ref={setNodeRef}
      className={`pb-exlib${isDragging ? ' pb-exlib--dragging' : ''}`}
      {...listeners}
      {...attributes}
    >
      <GripVertical size={14} className="pb-exlib__grip" />
      <div className="pb-exlib__body">
        <div className="pb-exlib__name">{exercise.name_mk}</div>
        {exercise.muscle_groups?.length ? (
          <div className="pb-exlib__meta">{exercise.muscle_groups.join(', ')}</div>
        ) : null}
      </div>
    </div>
  );
}

// -------------------- One exercise row in a day cell --------------------

function DayExerciseRow({
  we,
  isFirst,
  isLast,
  onSave,
  onRemove,
  onMove,
}: {
  we: WorkoutExercise;
  isFirst: boolean;
  isLast: boolean;
  onSave: (id: string, sets: number, reps: string) => void;
  onRemove: (we: WorkoutExercise) => void;
  onMove: (we: WorkoutExercise, direction: -1 | 1) => void;
}) {
  const [sets, setSets] = useState(String(we.sets));
  const [reps, setReps] = useState(we.reps);

  useEffect(() => {
    setSets(String(we.sets));
    setReps(we.reps);
  }, [we.sets, we.reps]);

  const commit = () => {
    const setsN = toInt(sets);
    const safeSets = Number.isInteger(setsN) && setsN > 0 ? setsN : we.sets;
    const safeReps = reps.trim() || we.reps;
    if (safeSets !== we.sets || safeReps !== we.reps) onSave(we.id, safeSets, safeReps);
    setSets(String(safeSets));
    setReps(safeReps);
  };

  return (
    <div className="pb-exitem">
      <div className="pb-exitem__body">
        <div className="pb-exitem__name">{we.exercise?.name_mk ?? 'Вежба'}</div>
        <div className="pb-exitem__inputs">
          <input
            className="pb-mini"
            value={sets}
            inputMode="numeric"
            aria-label="Серии"
            onChange={(e) => setSets(e.target.value)}
            onBlur={commit}
          />
          <span className="pb-exitem__x">×</span>
          <input
            className="pb-mini pb-mini--reps"
            value={reps}
            aria-label="Повторувања"
            onChange={(e) => setReps(e.target.value)}
            onBlur={commit}
          />
        </div>
      </div>
      <IconButton
        size="sm"
        aria-label="Помести нагоре"
        title="Помести нагоре"
        disabled={isFirst}
        onClick={() => onMove(we, -1)}
      >
        <ArrowUp size={13} />
      </IconButton>
      <IconButton
        size="sm"
        aria-label="Помести надолу"
        title="Помести надолу"
        disabled={isLast}
        onClick={() => onMove(we, 1)}
      >
        <ArrowDown size={13} />
      </IconButton>
      <IconButton size="sm" aria-label="Отстрани" title="Отстрани" onClick={() => onRemove(we)}>
        <X size={13} />
      </IconButton>
    </div>
  );
}

// -------------------- Droppable day column --------------------

function DayColumn({
  day,
  workout,
  onSave,
  onRemove,
  onMove,
  onAdd,
  onOpenDays,
  onRename,
  onDuplicate,
  duplicating,
}: {
  day: { day: number; full: string; short: string };
  workout: WorkoutWithExercises | undefined;
  onSave: (id: string, sets: number, reps: string) => void;
  onRemove: (we: WorkoutExercise) => void;
  onMove: (we: WorkoutExercise, direction: -1 | 1) => void;
  onAdd: (dayNumber: number) => void;
  onOpenDays: (workout: WorkoutWithExercises) => void;
  onRename: (workout: WorkoutWithExercises) => void;
  onDuplicate: (workout: WorkoutWithExercises) => void;
  duplicating: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day-${day.day}` });
  const list = workout?.workout_exercises ?? [];
  const otherDayCount = (workout?.day_numbers?.length ?? 0) - 1;

  return (
    <div className={`pb-day${isOver ? ' pb-day--over' : ''}`}>
      <div className="pb-day__head">
        <span className="pb-day__name">{day.full}</span>
        {workout && (
          <div className="pb-day__headActions">
            <IconButton size="sm" aria-label="Преименувај тренинг" title="Преименувај" onClick={() => onRename(workout)}>
              <Pencil size={12} />
            </IconButton>
            <IconButton
              size="sm"
              aria-label="Копирај тренинг"
              title="Копирај"
              disabled={duplicating}
              onClick={() => onDuplicate(workout)}
            >
              <CopyPlus size={12} />
            </IconButton>
          </div>
        )}
        <span className="pb-day__count">{list.length}</span>
      </div>
      <div ref={setNodeRef} className="pb-day__body">
        {list.length === 0 ? (
          <div className="pb-day__empty">
            {isOver ? 'Пушти тука' : 'Ден за одмор · повлечи вежба'}
          </div>
        ) : (
          list.map((we, index) => (
            <DayExerciseRow
              key={we.id}
              we={we}
              isFirst={index === 0}
              isLast={index === list.length - 1}
              onSave={onSave}
              onRemove={onRemove}
              onMove={onMove}
            />
          ))
        )}
      </div>
      {workout && (
        <button type="button" className="pb-day__days" onClick={() => onOpenDays(workout)}>
          {otherDayCount > 0 ? `И на уште ${otherDayCount} ден(а)` : 'Стави и на друг ден'}
        </button>
      )}
      <button type="button" className="pb-day__add" onClick={() => onAdd(day.day)}>
        <Plus size={13} /> Додади вежба
      </button>
    </div>
  );
}

// ------------------------------ Page ------------------------------

const ProgramsPage = () => {
  const { session } = useAuth();
  const toast = useToast();
  const coachId = session?.user?.id ?? '';

  const [programs, setPrograms] = useState<Program[]>([]);
  const [loadingPrograms, setLoadingPrograms] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [week, setWeek] = useState<WorkoutWithExercises[]>([]);
  const [loadingWeek, setLoadingWeek] = useState(false);

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [exQuery, setExQuery] = useState('');
  const [muscle, setMuscle] = useState<string>('');

  const [activeExercise, setActiveExercise] = useState<Exercise | null>(null);

  const [programModal, setProgramModal] = useState<{ open: boolean; editing: Program | null }>({
    open: false,
    editing: null,
  });
  const [picker, setPicker] = useState<{ open: boolean; day: number }>({ open: false, day: 1 });
  const [daysModal, setDaysModal] = useState<WorkoutWithExercises | null>(null);
  const [renameModal, setRenameModal] = useState<WorkoutWithExercises | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [duplicatingWorkoutId, setDuplicatingWorkoutId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title?: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const selected = useMemo(
    () => programs.find((p) => p.id === selectedId) ?? null,
    [programs, selectedId],
  );

  const workoutByDay = useMemo(() => {
    const map = new Map<number, WorkoutWithExercises>();
    for (const w of week) for (const d of w.day_numbers ?? []) map.set(d, w);
    return map;
  }, [week]);

  // Not on any day, so the grid can't show them · listed under it instead.
  const unplacedWorkouts = useMemo(
    () => week.filter((w) => !w.day_numbers?.length),
    [week],
  );

  const muscleGroups = useMemo(() => {
    const set = new Set<string>();
    for (const e of exercises) for (const m of e.muscle_groups ?? []) set.add(m);
    return Array.from(set).sort();
  }, [exercises]);

  const filteredExercises = useMemo(() => {
    const q = exQuery.trim().toLowerCase();
    return exercises.filter((e) => {
      if (q && !e.name_mk.toLowerCase().includes(q)) return false;
      if (muscle && !(e.muscle_groups ?? []).includes(muscle)) return false;
      return true;
    });
  }, [exercises, exQuery, muscle]);

  const loadPrograms = useCallback(async () => {
    setLoadingPrograms(true);
    const rows = await listPrograms();
    setPrograms(rows);
    setLoadingPrograms(false);
    setSelectedId((prev) => {
      if (prev && rows.some((p) => p.id === prev)) return prev;
      return rows[0]?.id ?? null;
    });
  }, []);

  const loadWeek = useCallback(async (programId: string) => {
    setLoadingWeek(true);
    const rows = await getWeeklyWorkouts(programId);
    setWeek(rows);
    setLoadingWeek(false);
  }, []);

  useEffect(() => {
    void loadPrograms();
  }, [loadPrograms]);

  useEffect(() => {
    if (selectedId) void loadWeek(selectedId);
    else setWeek([]);
  }, [selectedId, loadWeek]);

  useEffect(() => {
    void listExercises().then(setExercises);
  }, []);

  const doDeleteProgram = async (program: Program) => {
    const res = await deleteProgram(program.id);
    if (!res.success) return toast.error(res.error ?? 'Не успеа бришењето.');
    if (res.error) toast.error(res.error);
    if (selectedId === program.id) setSelectedId(null);
    await loadPrograms();
  };

  const handleDeleteProgram = async (program: Program) => {
    const assigned = await isProgramAssigned(program.id);
    setConfirmState({
      message: assigned
        ? `„${program.name}“ е доделена на клиент. Ако ја избришеш, ќе исчезне и од неговиот распоред, од оваа недела натаму.`
        : `Избриши ја програмата „${program.name}“ и сите нејзини тренинзи?`,
      onConfirm: () => void doDeleteProgram(program),
    });
  };

  const handleDuplicateProgram = async (program: Program) => {
    const res = await duplicateProgram(program.id, coachId);
    if (!res.success) return toast.error(res.error ?? 'Не успеа копирањето.');
    await loadPrograms();
    if (res.program) setSelectedId(res.program.id);
  };

  const dropExerciseOnDay = async (dayNumber: number, exercise: Exercise) => {
    if (!selectedId) return;
    const res = await addExerciseToDay(selectedId, dayNumber, exercise.id, coachId);
    if (!res.success) return toast.error(res.error ?? 'Не успеа додавањето.');
    await loadWeek(selectedId);
  };

  /**
   * Toggle `dayNumber` on/off the workout currently open in the days modal.
   * Turning a day on that belongs to another workout bumps that workout off
   * it first (never leaves two workouts silently sharing one day).
   */
  const handleToggleWorkoutDay = async (dayNumber: number) => {
    if (!selectedId || !daysModal) return;
    const current = daysModal.day_numbers ?? [];
    const turningOn = !current.includes(dayNumber);

    if (turningOn) {
      const owner = week.find((w) => w.id !== daysModal.id && (w.day_numbers ?? []).includes(dayNumber));
      if (owner) {
        const ownerNext = (owner.day_numbers ?? []).filter((d) => d !== dayNumber);
        const bumpRes = await setWorkoutDays(owner.id, ownerNext);
        if (!bumpRes.success) return toast.error(bumpRes.error ?? 'Не успеа промената.');
      }
    }

    const next = turningOn ? [...current, dayNumber] : current.filter((d) => d !== dayNumber);
    const res = await setWorkoutDays(daysModal.id, next);
    if (!res.success) return toast.error(res.error ?? 'Не успеа промената.');
    await loadWeek(selectedId);
    setDaysModal((prev) => (prev ? { ...prev, day_numbers: next.length ? next : null } : prev));
  };

  /**
   * Deep-copy a workout (with its exercises) and immediately open the
   * rename modal on the copy, so the coach can rename it right away
   * instead of hunting for it under its auto-generated "(копија)" name.
   */
  const handleDuplicateWorkout = async (workout: WorkoutWithExercises) => {
    if (!selectedId || duplicatingWorkoutId) return;
    setDuplicatingWorkoutId(workout.id);
    const res = await duplicateWorkout(workout, coachId);
    setDuplicatingWorkoutId(null);
    if (!res.success || !res.workout) return toast.error(res.error ?? 'Не успеа копирањето.');
    await loadWeek(selectedId);
    setRenameModal({ ...res.workout, workout_exercises: workout.workout_exercises });
  };

  const handleDeleteWorkout = (workout: WorkoutWithExercises) => {
    setConfirmState({
      title: 'Избриши тренинг',
      message: `Избриши го тренингот „${workout.name}“?`,
      onConfirm: () => {
        void (async () => {
          const res = await deleteWorkout(workout.id);
          if (!res.success) return toast.error(res.error ?? 'Не успеа бришењето.');
          if (selectedId) await loadWeek(selectedId);
        })();
      },
    });
  };

  const handleSaveRename = async (name: string) => {
    if (!renameModal || !selectedId) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    setRenaming(true);
    const res = await updateWorkout(renameModal.id, {
      name: trimmed,
      description: renameModal.description,
      estimated_duration_minutes: renameModal.estimated_duration_minutes,
    });
    setRenaming(false);
    if (!res.success) return toast.error(res.error ?? 'Не успеа преименувањето.');
    setRenameModal(null);
    await loadWeek(selectedId);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const ex = event.active.data.current?.exercise as Exercise | undefined;
    setActiveExercise(ex ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveExercise(null);
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith('day-')) return;
    const dayNumber = Number(overId.slice(4));
    const exercise = active.data.current?.exercise as Exercise | undefined;
    if (!exercise || !Number.isInteger(dayNumber)) return;
    void dropExerciseOnDay(dayNumber, exercise);
  };

  const handleSaveExercise = async (id: string, sets: number, reps: string) => {
    const target = week
      .flatMap((w) => w.workout_exercises)
      .find((we) => we.id === id);
    const setDetails = target ? followGeneralValues(target, sets, reps) : null;
    // optimistic local update
    setWeek((prev) =>
      prev.map((w) => ({
        ...w,
        workout_exercises: w.workout_exercises.map((we) =>
          we.id === id ? { ...we, sets, reps, set_details: setDetails } : we,
        ),
      })),
    );
    const res = await updateWorkoutExercise(id, {
      sets,
      reps,
      rest_seconds: target?.rest_seconds ?? 60,
      notes: target?.notes ?? null,
      set_details: setDetails,
    });
    if (!res.success) {
      toast.error(res.error ?? 'Не успеа зачувувањето.');
      if (selectedId) await loadWeek(selectedId);
    }
  };

  /**
   * Move an exercise one slot up/down inside its day. Optimistic reorder in
   * state; reorderWorkoutExercises persists order_index for the moved rows
   * (it receives the rows with their OLD order_index so it writes only the
   * ones whose position changed). On failure: toast + reload the week.
   */
  const handleMoveExercise = async (we: WorkoutExercise, direction: -1 | 1) => {
    const workout = week.find((w) => w.workout_exercises.some((x) => x.id === we.id));
    if (!workout) return;

    const list = [...workout.workout_exercises];
    const index = list.findIndex((x) => x.id === we.id);
    const targetIndex = index + direction;
    if (index === -1 || targetIndex < 0 || targetIndex >= list.length) return;

    const [moved] = list.splice(index, 1);
    list.splice(targetIndex, 0, moved);

    setWeek((prev) =>
      prev.map((w) =>
        w.id === workout.id
          ? { ...w, workout_exercises: list.map((x, i) => ({ ...x, order_index: i + 1 })) }
          : w,
      ),
    );

    const res = await reorderWorkoutExercises(list);
    if (!res.success) {
      toast.error(res.error ?? 'Не успеа промената на редоследот.');
      if (selectedId) await loadWeek(selectedId);
    }
  };

  const handleRemoveExercise = async (we: WorkoutExercise) => {
    setWeek((prev) =>
      prev.map((w) => ({
        ...w,
        workout_exercises: w.workout_exercises.filter((x) => x.id !== we.id),
      })),
    );
    const res = await removeWorkoutExercise(we.id);
    if (!res.success) {
      toast.error(res.error ?? 'Не успеа отстранувањето.');
      if (selectedId) await loadWeek(selectedId);
    }
  };

  const pickerDayLabel =
    PROGRAM_DAYS.find((d) => d.day === picker.day)?.full ?? '';

  return (
    <div className="page">
      <div className="page-head u-row u-between u-wrap u-gap-md">
        <div>
          <h1 className="u-page-title">Програми</h1>
          <p className="u-muted">
            Гради неделни програми · повлечи вежби во деновите од неделата.
          </p>
        </div>
        <Button
          leftIcon={<Plus size={16} />}
          onClick={() => setProgramModal({ open: true, editing: null })}
        >
          Нова програма
        </Button>
      </div>

      <div className="pb-layout">
        {/* Master: program list */}
        <Card title="Програми" flush>
          <div className="pb-plist">
            {loadingPrograms ? (
              <div className="u-col u-gap-sm" aria-label="Вчитување…">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} variant="block" height={48} />
                ))}
              </div>
            ) : programs.length === 0 ? (
              <EmptyState
                icon={<ClipboardList size={22} />}
                title="Нема програми"
                description="Креирај ја првата програма горе десно."
              />
            ) : (
              programs.map((p) => (
                <div
                  key={p.id}
                  className={`pb-prow${p.id === selectedId ? ' pb-prow--active' : ''}`}
                >
                  <button
                    type="button"
                    className="pb-prow__body"
                    onClick={() => setSelectedId(p.id)}
                  >
                    <div className="pb-prow__name">{p.name}</div>
                    <div className="pb-prow__meta">
                      {p.duration_weeks} нед. · {difficultyLabel(p.difficulty)}
                      {p.is_starter ? ' · почетна' : ''}
                    </div>
                  </button>
                  <IconButton
                    size="sm"
                    aria-label="Измени"
                    title="Измени"
                    onClick={() => setProgramModal({ open: true, editing: p })}
                  >
                    <Pencil size={14} />
                  </IconButton>
                  <IconButton
                    size="sm"
                    aria-label="Дуплирај"
                    title="Дуплирај"
                    onClick={() => handleDuplicateProgram(p)}
                  >
                    <CopyPlus size={14} />
                  </IconButton>
                  <IconButton
                    size="sm"
                    variant="danger"
                    aria-label="Избриши"
                    title="Избриши"
                    onClick={() => handleDeleteProgram(p)}
                  >
                    <Trash2 size={14} />
                  </IconButton>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Detail: weekly builder */}
        <div>
          {!selected ? (
            <Card>
              <EmptyState
                icon={<Dumbbell size={22} />}
                title="Избери програма"
                description="Избери програма лево за да ја градиш неделата."
              />
            </Card>
          ) : (
            <div className="pb-detail">
              <div className="u-row u-between u-wrap u-gap-md">
                <div>
                  <h2 className="u-section-title">{selected.name}</h2>
                  {selected.description && <p className="u-muted">{selected.description}</p>}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Pencil size={15} />}
                  onClick={() => setProgramModal({ open: true, editing: selected })}
                >
                  Измени детали
                </Button>
              </div>

              <DndContext
                sensors={sensors}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
              >
                <div className="pb-builder">
                  {/* Weekly grid · two stacked rows (Пон–Чет, Пет–Нед) so the
                      full week fits without shrinking cells or scrolling. */}
                  <div className="pb-weeks">
                    {loadingWeek ? (
                      <Spinner center label="Вчитување…" />
                    ) : (
                      <>
                        {[PROGRAM_DAYS.slice(0, 4), PROGRAM_DAYS.slice(4)].map(
                          (days, rowIdx) => (
                            <div key={rowIdx} className="pb-week">
                              {days.map((d) => (
                                <DayColumn
                                  key={d.day}
                                  day={d}
                                  workout={workoutByDay.get(d.day)}
                                  onSave={(id, sets, reps) => void handleSaveExercise(id, sets, reps)}
                                  onRemove={handleRemoveExercise}
                                  onMove={handleMoveExercise}
                                  onAdd={(day) => setPicker({ open: true, day })}
                                  onOpenDays={(w) => setDaysModal(w)}
                                  onRename={(w) => setRenameModal(w)}
                                  onDuplicate={(w) => void handleDuplicateWorkout(w)}
                                  duplicating={duplicatingWorkoutId === workoutByDay.get(d.day)?.id}
                                />
                              ))}
                            </div>
                          ),
                        )}
                        {unplacedWorkouts.length > 0 && (
                          <div className="pb-unplaced">
                            <span className="pb-day__name">Тренинзи без ден</span>
                            <p className="pb-unplaced__hint">
                              Кога ќе ја доделиш програмата, овие одат на првите слободни денови.
                            </p>
                            {unplacedWorkouts.map((w) => (
                              <div key={w.id} className="pb-unplaced__row">
                                <span>{w.name}</span>
                                <div className="pb-day__headActions">
                                  <Button size="sm" variant="secondary" onClick={() => setDaysModal(w)}>
                                    Избери ден
                                  </Button>
                                  <IconButton size="sm" aria-label="Преименувај тренинг" title="Преименувај" onClick={() => setRenameModal(w)}>
                                    <Pencil size={12} />
                                  </IconButton>
                                  <IconButton size="sm" aria-label="Избриши тренинг" title="Избриши" onClick={() => handleDeleteWorkout(w)}>
                                    <Trash2 size={12} />
                                  </IconButton>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Exercises sidebar (right of the grid) */}
                  <aside className="pb-sidebar">
                    <div className="pb-sidebar__head">
                      <div className="pb-search">
                        <Search size={15} className="pb-search__icon" />
                        <input
                          className="pb-search__input"
                          value={exQuery}
                          onChange={(e) => setExQuery(e.target.value)}
                          placeholder="Пребарај вежба…"
                        />
                      </div>
                      <Select
                        size="sm"
                        value={muscle}
                        onChange={(e) => setMuscle(e.target.value)}
                      >
                        <option value="">Сите мускулни групи</option>
                        {muscleGroups.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="pb-exliblist">
                      {filteredExercises.length === 0 ? (
                        <EmptyState compact title="Нема пронајдени вежби." />
                      ) : (
                        filteredExercises.map((ex) => (
                          <DraggableExercise key={ex.id} exercise={ex} />
                        ))
                      )}
                    </div>
                  </aside>
                </div>

                <DragOverlay>
                  {activeExercise ? (
                    <div className="pb-drag-overlay">{activeExercise.name_mk}</div>
                  ) : null}
                </DragOverlay>
              </DndContext>
            </div>
          )}
        </div>
      </div>

      <ProgramModal
        open={programModal.open}
        editing={programModal.editing}
        createdBy={coachId}
        onClose={() => setProgramModal({ open: false, editing: null })}
        onSaved={(program) => {
          setProgramModal({ open: false, editing: null });
          void loadPrograms().then(() => {
            if (program) setSelectedId(program.id);
          });
        }}
      />

      <ExercisePickerModal
        open={picker.open}
        dayLabel={pickerDayLabel}
        exercises={exercises}
        onClose={() => setPicker((p) => ({ ...p, open: false }))}
        onPick={(exercise) => {
          setPicker((p) => ({ ...p, open: false }));
          void dropExerciseOnDay(picker.day, exercise);
        }}
      />

      <RenameWorkoutModal
        open={renameModal != null}
        workout={renameModal}
        saving={renaming}
        onClose={() => setRenameModal(null)}
        onSave={(name) => void handleSaveRename(name)}
      />

      <WorkoutDaysModal
        open={daysModal != null}
        workout={daysModal}
        workoutByDay={workoutByDay}
        onClose={() => setDaysModal(null)}
        onToggle={(dayNumber) => void handleToggleWorkoutDay(dayNumber)}
      />

      <ConfirmDialog
        open={confirmState != null}
        title={confirmState?.title ?? 'Избриши програма'}
        message={confirmState?.message}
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

export default ProgramsPage;
