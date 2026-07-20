/**
 * ExercisesPage — the exercise library. Searchable + muscle-group filtered
 * table; create / edit via a Modal form; delete with confirm.
 */

import { useMemo, useState } from 'react';
import { Dumbbell, Search, Plus, Pencil } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  Card,
  Table,
  Badge,
  Button,
  Input,
  Field,
  Modal,
  Spinner,
  EmptyState,
  type Column,
} from '../components/ui';
import {
  useExercises,
  MUSCLE_GROUPS_MK,
  DIFFICULTY_OPTIONS,
  difficultyLabel,
  type ExerciseRow,
  type ExerciseInput,
  type Difficulty,
} from '../lib/exercises';

const emptyForm: ExerciseInput = {
  name_mk: '',
  name_en: '',
  description_mk: null,
  muscle_groups: [],
  difficulty: 'beginner',
  media_url: '',
  thumbnail_url: null,
  is_starter_exercise: false,
};

const toForm = (ex: ExerciseRow): ExerciseInput => ({
  name_mk: ex.name_mk,
  name_en: ex.name_en,
  description_mk: ex.description_mk,
  muscle_groups: ex.muscle_groups ?? [],
  difficulty: ex.difficulty,
  media_url: ex.video_url || ex.youtube_url || '',
  thumbnail_url: ex.thumbnail_url,
  is_starter_exercise: ex.is_starter_exercise,
});

const ExercisesPage = () => {
  const { session } = useAuth();
  const { exercises, loading, error, createExercise, updateExercise, deleteExercise } = useExercises();

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExerciseRow | null>(null);
  const [form, setForm] = useState<ExerciseInput>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      const matchesQuery =
        !q ||
        ex.name_mk.toLowerCase().includes(q) ||
        (ex.name_en || '').toLowerCase().includes(q);
      const matchesMuscle = !muscleFilter || (ex.muscle_groups ?? []).includes(muscleFilter);
      return matchesQuery && matchesMuscle;
    });
  }, [exercises, query, muscleFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (ex: ExerciseRow) => {
    setEditing(ex);
    setForm(toForm(ex));
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving || deleting) return;
    setModalOpen(false);
  };

  const toggleMuscle = (group: string) => {
    setForm((f) => ({
      ...f,
      muscle_groups: f.muscle_groups.includes(group)
        ? f.muscle_groups.filter((g) => g !== group)
        : [...f.muscle_groups, group],
    }));
  };

  const handleSave = async () => {
    if (!form.name_mk.trim()) return setFormError('Внеси име на вежбата на македонски.');
    if (!form.name_en.trim()) return setFormError('Внеси име на вежбата на англиски.');
    if (form.muscle_groups.length === 0) return setFormError('Избери барем една мускулна група.');
    if (!form.media_url.trim()) return setFormError('Внеси видео URL (YouTube или директен линк).');
    if (!session?.user?.id) return setFormError('Не си најавен.');

    const payload: ExerciseInput = {
      ...form,
      name_mk: form.name_mk.trim(),
      name_en: form.name_en.trim(),
      description_mk: form.description_mk?.trim() || null,
      thumbnail_url: form.thumbnail_url?.trim() || null,
    };

    setSaving(true);
    setFormError(null);
    const result = editing
      ? await updateExercise(editing.id, payload)
      : await createExercise(payload, session.user.id);
    setSaving(false);

    if (result.success) {
      setModalOpen(false);
    } else {
      setFormError(result.error || 'Неуспешно зачувување на вежбата.');
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!window.confirm(`Избриши ја вежбата „${editing.name_mk}“? Оваа акција не може да се врати.`)) {
      return;
    }
    setDeleting(true);
    setFormError(null);
    const result = await deleteExercise(editing.id);
    setDeleting(false);
    if (result.success) {
      setModalOpen(false);
    } else {
      setFormError(result.error || 'Неуспешно бришење на вежбата.');
    }
  };

  const columns: Column<ExerciseRow>[] = [
    {
      key: 'name',
      header: 'Вежба',
      render: (ex) => (
        <div className="u-col" style={{ gap: 2 }}>
          <span style={{ fontWeight: 600 }}>{ex.name_mk}</span>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-text-subtle)' }}>
            {ex.name_en}
          </span>
        </div>
      ),
    },
    {
      key: 'muscles',
      header: 'Мускулни групи',
      render: (ex) => (
        <div className="u-row u-wrap" style={{ gap: 6 }}>
          {(ex.muscle_groups ?? []).map((g) => (
            <Badge key={g} tone="neutral">
              {g}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: 'difficulty',
      header: 'Тежина',
      width: '130px',
      render: (ex) => <span className="u-muted">{difficultyLabel(ex.difficulty)}</span>,
    },
    {
      key: 'starter',
      header: 'Бесплатна',
      align: 'center',
      width: '120px',
      render: (ex) => (ex.is_starter_exercise ? <Badge tone="primary">Да</Badge> : <span className="u-subtle">—</span>),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '60px',
      render: (ex) => (
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<Pencil size={14} />}
          onClick={(e) => {
            e.stopPropagation();
            openEdit(ex);
          }}
        >
          Уреди
        </Button>
      ),
    },
  ];

  return (
    <div className="page">
      <div className="page-head u-row u-between u-wrap" style={{ alignItems: 'flex-end' }}>
        <div className="u-col" style={{ gap: 'var(--space-xs)' }}>
          <h1 className="u-page-title">Вежби</h1>
          <p className="u-muted">{loading ? 'Се вчитува…' : `${exercises.length} вежби во библиотеката`}</p>
        </div>
        <Button leftIcon={<Plus size={16} />} onClick={openCreate}>
          Нова вежба
        </Button>
      </div>

      <div className="u-row u-wrap u-gap-md">
        <div className="u-row u-grow" style={{ position: 'relative', minWidth: 240 }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-text-subtle)',
              pointerEvents: 'none',
            }}
          />
          <Input
            placeholder="Пребарај вежба…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 36 }}
          />
        </div>
        <select
          className="input"
          value={muscleFilter}
          onChange={(e) => setMuscleFilter(e.target.value)}
          style={{ maxWidth: 220 }}
        >
          <option value="">Сите мускулни групи</option>
          {MUSCLE_GROUPS_MK.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <Card>
          <EmptyState title="Грешка" description={error} icon={<Dumbbell size={40} />} />
        </Card>
      ) : loading ? (
        <Card>
          <Spinner center label="Се вчитуваат вежбите" />
        </Card>
      ) : (
        <Card flush>
          <Table
            columns={columns}
            rows={rows}
            rowKey={(ex) => ex.id}
            onRowClick={(ex) => openEdit(ex)}
            empty={
              <EmptyState
                title={exercises.length === 0 ? 'Нема вежби' : 'Нема резултати'}
                description={
                  exercises.length === 0
                    ? 'Додади ја првата вежба со копчето горе.'
                    : 'Промени го пребарувањето или филтерот.'
                }
                icon={<Dumbbell size={40} />}
              />
            }
          />
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? 'Уреди вежба' : 'Нова вежба'}
        footer={
          <div className="u-row u-between" style={{ width: '100%' }}>
            {editing ? (
              <Button variant="danger" onClick={handleDelete} disabled={saving || deleting}>
                {deleting ? 'Се брише…' : 'Избриши'}
              </Button>
            ) : (
              <span />
            )}
            <div className="u-row u-gap-sm">
              <Button variant="secondary" onClick={closeModal} disabled={saving || deleting}>
                Откажи
              </Button>
              <Button onClick={handleSave} disabled={saving || deleting}>
                {saving ? 'Се зачувува…' : 'Зачувај'}
              </Button>
            </div>
          </div>
        }
      >
        <div className="u-col u-gap-md">
          <Field
            label="Име (мк)"
            value={form.name_mk}
            onChange={(e) => setForm((f) => ({ ...f, name_mk: e.target.value }))}
            placeholder="пр. Клек со шипка"
          />
          <Field
            label="Име (англиски)"
            value={form.name_en}
            onChange={(e) => setForm((f) => ({ ...f, name_en: e.target.value }))}
            placeholder="e.g. Barbell Squat"
          />

          <div className="field">
            <label className="field__label">Опис</label>
            <textarea
              className="input"
              rows={3}
              value={form.description_mk ?? ''}
              onChange={(e) => setForm((f) => ({ ...f, description_mk: e.target.value }))}
              placeholder="Опиши ја вежбата…"
            />
          </div>

          <div className="field">
            <label className="field__label">Мускулни групи</label>
            <div className="u-row u-wrap" style={{ gap: 8 }}>
              {MUSCLE_GROUPS_MK.map((g) => {
                const selected = form.muscle_groups.includes(g);
                return (
                  <Button
                    key={g}
                    type="button"
                    size="sm"
                    variant={selected ? 'primary' : 'secondary'}
                    onClick={() => toggleMuscle(g)}
                  >
                    {g}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label className="field__label">Тежина</label>
            <div className="u-row u-wrap" style={{ gap: 8 }}>
              {DIFFICULTY_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  size="sm"
                  variant={form.difficulty === opt.value ? 'primary' : 'secondary'}
                  onClick={() => setForm((f) => ({ ...f, difficulty: opt.value as Difficulty }))}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          <Field
            label="Видео URL"
            value={form.media_url}
            onChange={(e) => setForm((f) => ({ ...f, media_url: e.target.value }))}
            placeholder="YouTube линк или .mp4 / r2.dev линк"
          />
          <Field
            label="Слика URL"
            value={form.thumbnail_url ?? ''}
            onChange={(e) => setForm((f) => ({ ...f, thumbnail_url: e.target.value }))}
            placeholder="Незадолжително"
          />

          <label className="u-row u-gap-sm" style={{ cursor: 'pointer', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={form.is_starter_exercise}
              onChange={(e) => setForm((f) => ({ ...f, is_starter_exercise: e.target.checked }))}
            />
            <span>Достапна за бесплатни корисници</span>
          </label>

          {formError && (
            <p style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-sm)' }}>{formError}</p>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default ExercisesPage;
