/**
 * MealPlansPage · meal-plan library + full-week builder.
 *
 * Left: plan list (create / duplicate / rename / delete / select).
 * Right: for the selected plan, a 7-weekday (Пон–Нед) × 4-slot
 * (појадок/ручек/ужина/вечера) grid. Each cell lists its meals with inline
 * add (food-search combobox over `foods` with grams → auto macros, OR manual
 * name+calories+macros) and inline edit/delete · no modal-per-item friction.
 * Toolbar: copy-day, copy-to-all, duplicate plan, assign-to-clients.
 *
 * Weekday convention: 0 = Monday. Decimal comma tolerated in numeric inputs.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CopyPlus,
  GripVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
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
import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { uploadToR2 } from '../lib/r2Upload';
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Modal,
  Select,
  Skeleton,
  Spinner,
  Textarea,
  useToast,
} from '../components/ui';
import {
  DAYS_FULL_MK,
  DAYS_SHORT_MK,
  MEAL_SLOTS,
  WEEKDAYS,
  useMealPlanBuilder,
  type AddItemInput,
  type MealPlanItem,
  type MealSlot,
} from '../lib/mealPlans';
import {
  listFoods,
  searchFoods,
  createFood,
  updateFood,
  type Food,
  type FoodInput,
} from '../lib/foods';
import {
  listMealTemplates,
  createMealTemplate,
  updateMealTemplate,
  deleteMealTemplate,
  type MealTemplate,
  type MealComponent,
} from '../lib/mealTemplates';
import { useAuth } from '../contexts/AuthContext';
import './MealPlansPage.css';
import { safeImageSrc } from '../lib/safeUrl';

const round1 = (n: number) => Math.round(n * 10) / 10;
const num = (v: string) => Number(v.trim().replace(',', '.'));

type ClientRow = { id: string; full_name: string | null; username: string };

// --------------------- Drag & drop id helpers ---------------------

const cellDropId = (weekday: number, slot: MealSlot) => `cell::${weekday}::${slot}`;

interface CellDropData {
  weekday: number;
  slot: MealSlot;
}

// --------------------- Draggable food row (sidebar) ---------------------

function DraggableFood({ food, onEdit }: { food: Food; onEdit: (f: Food) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `food::${food.id}`,
    data: { food },
  });
  return (
    <div
      ref={setNodeRef}
      className={`mp-food${isDragging ? ' mp-food--dragging' : ''}`}
      title="Влечи во ќелија · клик за измена"
      onClick={() => onEdit(food)}
      {...listeners}
      {...attributes}
    >
      <GripVertical size={13} className="mp-food__grip" />
      <div className="mp-food__body">
        <div className="mp-food__name">{food.name_mk}</div>
        <div className="mp-food__meta">{food.kcal_per_100} кал/100г</div>
      </div>
    </div>
  );
}

// --------------------- Foods sidebar ---------------------

const EMPTY_FOOD: FoodInput = {
  name_mk: '',
  category: 'друго',
  kcal_per_100: 0,
  protein_per_100: 0,
  carbs_per_100: 0,
  fat_per_100: 0,
};

function FoodsSidebar() {
  const { session } = useAuth();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [all, setAll] = useState<Food[]>([]);
  const [results, setResults] = useState<Food[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // add / edit food form
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<{ name: string; kcal: string; p: string; c: string; f: string }>(
    { name: '', kcal: '', p: '', c: '', f: '' },
  );
  const [savingFood, setSavingFood] = useState(false);

  const openAdd = () => {
    setEditingId(null);
    setForm({ name: '', kcal: '', p: '', c: '', f: '' });
    setAddOpen(true);
  };

  const openEdit = (food: Food) => {
    setEditingId(food.id);
    setForm({
      name: food.name_mk,
      kcal: String(food.kcal_per_100),
      p: String(food.protein_per_100),
      c: String(food.carbs_per_100),
      f: String(food.fat_per_100),
    });
    setAddOpen(true);
  };

  const submitFood = async () => {
    const name = form.name.trim();
    if (!name || !session?.user?.id) return;
    setSavingFood(true);
    const input: FoodInput = {
      ...EMPTY_FOOD,
      name_mk: name,
      kcal_per_100: Math.round(num(form.kcal) || 0),
      protein_per_100: round1(num(form.p) || 0),
      carbs_per_100: round1(num(form.c) || 0),
      fat_per_100: round1(num(form.f) || 0),
    };
    if (editingId) {
      const res = await updateFood(editingId, input);
      setSavingFood(false);
      if (res.success) {
        setAll((prev) =>
          prev.map((food) => (food.id === editingId ? { ...food, ...input } : food)),
        );
        setAddOpen(false);
      } else {
        toast.error(res.error ?? 'Не успеа измената.');
      }
      return;
    }
    const res = await createFood(input, session.user.id);
    setSavingFood(false);
    if (res.success && res.food) {
      setAll((prev) => [res.food as Food, ...prev]);
      setAddOpen(false);
    } else {
      toast.error(res.error ?? 'Не успеа додавањето.');
    }
  };

  useEffect(() => {
    void listFoods().then(setAll);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const runSearch = (q: string) => {
    setQuery(q);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      const rows = await searchFoods(q);
      setResults(rows);
      setSearching(false);
    }, 250);
  };

  const searchMode = query.trim().length >= 2;
  const list = searchMode ? results : all;

  return (
    <aside className="mp-foods">
      <div className="mp-foods__head">
        <div className="mp-foods__title">Храна</div>
        <div className="mp-foods__hint">Влечи во ќелија</div>
      </div>
      <div className="mp-foods__search">
        <Search size={14} className="mp-foods__searchicon" />
        <Input
          value={query}
          onChange={(e) => runSearch(e.target.value)}
          placeholder="Пребарај храна…"
        />
      </div>
      <div className="mp-foods__list">
        {searchMode && searching && <div className="mp-foods__empty">Пребарување…</div>}
        {searchMode && !searching && list.length === 0 && (
          <button
            type="button"
            className="mp-foods__addmissing"
            onClick={() => {
              openAdd();
              setForm({ name: query.trim(), kcal: '', p: '', c: '', f: '' });
            }}
          >
            <Plus size={14} /> Додади „{query.trim()}“
          </button>
        )}
        {!searchMode && list.length === 0 && (
          <div className="mp-foods__empty">Нема внесена храна.</div>
        )}
        {list.map((f) => (
          <DraggableFood key={f.id} food={f} onEdit={openEdit} />
        ))}
      </div>

      <button type="button" className="mp-foods__addbtn" onClick={openAdd}>
        <Plus size={15} /> Нова храна
      </button>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editingId ? 'Измени храна (на 100 г)' : 'Нова храна (на 100 г)'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Откажи
            </Button>
            <Button onClick={submitFood} disabled={!form.name.trim() || savingFood}>
              {savingFood ? 'Се зачувува…' : 'Зачувај'}
            </Button>
          </>
        }
      >
        <div className="mp-foodform">
          <label className="mp-field">
            <span className="mp-field__label">Име на храна</span>
            <Input
              placeholder="пр. Пилешки гради"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <p className="mp-foodform__hint">Вредности на 100 г</p>
          <div className="mp-foodform__row">
            <label className="mp-field">
              <span className="mp-field__label">Калории (кал)</span>
              <Input
                inputMode="decimal"
                placeholder="0"
                value={form.kcal}
                onChange={(e) => setForm({ ...form, kcal: e.target.value })}
              />
            </label>
            <label className="mp-field">
              <span className="mp-field__label">Протеини (г)</span>
              <Input
                inputMode="decimal"
                placeholder="0"
                value={form.p}
                onChange={(e) => setForm({ ...form, p: e.target.value })}
              />
            </label>
            <label className="mp-field">
              <span className="mp-field__label">Јаглехидрати (г)</span>
              <Input
                inputMode="decimal"
                placeholder="0"
                value={form.c}
                onChange={(e) => setForm({ ...form, c: e.target.value })}
              />
            </label>
            <label className="mp-field">
              <span className="mp-field__label">Масти (г)</span>
              <Input
                inputMode="decimal"
                placeholder="0"
                value={form.f}
                onChange={(e) => setForm({ ...form, f: e.target.value })}
              />
            </label>
          </div>
        </div>
      </Modal>
    </aside>
  );
}

// --------------------- Draggable saved meal (right sidebar) ---------------------

/** Downscale to max 800px JPEG so meal photos stay light. */
async function downscaleImage(file: File, maxPx: number): Promise<File> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxPx / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.type === 'image/jpeg') return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.82),
  );
  return new File([blob ?? file], 'meal.jpg', { type: 'image/jpeg' });
}

function DraggableMeal({
  meal,
  onEdit,
}: {
  meal: MealTemplate;
  onEdit: (m: MealTemplate) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `meal::${meal.id}`,
    data: { meal },
  });
  return (
    <div
      ref={setNodeRef}
      className={`mp-meal${isDragging ? ' mp-meal--dragging' : ''}`}
      title="Влечи во ќелија · клик за измена"
      onClick={() => onEdit(meal)}
      {...listeners}
      {...attributes}
    >
      <GripVertical size={13} className="mp-meal__grip" />
      {safeImageSrc(meal.image_url) ? <img src={safeImageSrc(meal.image_url)!} alt="" className="mp-meal__thumb" /> : null}
      <div className="mp-meal__body">
        <div className="mp-meal__name">{meal.name}</div>
        <div className="mp-meal__meta">
          {meal.calories} кал · {meal.components.length}{' '}
          {meal.components.length === 1 ? 'состојка' : 'состојки'}
          {meal.category ? ` · ${meal.category}` : ''}
        </div>
      </div>
    </div>
  );
}

// --------------------- Meals sidebar (whole-meals library) ---------------------

function MealsSidebar() {
  const { session } = useAuth();
  const toast = useToast();
  const [all, setAll] = useState<MealTemplate[]>([]);
  const [search, setSearch] = useState('');
  const [confirmMeal, setConfirmMeal] = useState<MealTemplate | null>(null);

  // builder modal
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [category, setCategory] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imgPct, setImgPct] = useState<number | null>(null);
  const [components, setComponents] = useState<MealComponent[]>([]);
  const [editingComp, setEditingComp] = useState<{
    index: number;
    grams: string;
    kcal: string;
    protein: string;
    carbs: string;
    fat: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  // ingredient picker (inside builder)
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // inline "create missing ingredient" form
  const [foodFormOpen, setFoodFormOpen] = useState(false);
  const [foodForm, setFoodForm] = useState({ name: '', kcal: '', p: '', c: '', f: '' });
  const [savingFood, setSavingFood] = useState(false);

  useEffect(() => {
    void listMealTemplates().then(setAll);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const resetPicker = () => {
    setQuery('');
    setResults([]);
    setSearching(false);
    setPicked(null);
    setGrams('100');
    setFoodFormOpen(false);
    setFoodForm({ name: '', kcal: '', p: '', c: '', f: '' });
    setEditingComp(null);
  };

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setPrepNotes('');
    setCategory('');
    setImageUrl(null);
    setComponents([]);
    resetPicker();
    setBuilderOpen(true);
  };
  const openEdit = (m: MealTemplate) => {
    setEditingId(m.id);
    setName(m.name);
    setPrepNotes(m.prep_notes ?? '');
    setCategory(m.category ?? '');
    setImageUrl(m.image_url ?? null);
    setComponents(m.components ?? []);
    resetPicker();
    setBuilderOpen(true);
  };

  const runSearch = (q: string) => {
    setQuery(q);
    setPicked(null);
    setFoodFormOpen(false);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      setResults(await searchFoods(q));
      setSearching(false);
    }, 250);
  };

  const totals = useMemo(
    () =>
      components.reduce(
        (t, c) => ({
          kcal: t.kcal + c.kcal,
          p: t.p + c.protein,
          c: t.c + c.carbs,
          f: t.f + c.fat,
        }),
        { kcal: 0, p: 0, c: 0, f: 0 },
      ),
    [components],
  );

  const addComponent = () => {
    if (!picked) return;
    const g = num(grams);
    if (!Number.isFinite(g) || g <= 0) return;
    setComponents((prev) => [
      ...prev,
      {
        food_id: picked.id,
        name: picked.name_mk,
        grams: g,
        kcal: Math.round((picked.kcal_per_100 * g) / 100),
        protein: round1((picked.protein_per_100 * g) / 100),
        carbs: round1((picked.carbs_per_100 * g) / 100),
        fat: round1((picked.fat_per_100 * g) / 100),
      },
    ]);
    resetPicker();
  };

  const removeComponent = (i: number) => {
    setComponents((prev) => prev.filter((_, idx) => idx !== i));
    setEditingComp(null);
  };

  const openComponentEdit = (i: number, c: MealComponent) =>
    setEditingComp({
      index: i,
      grams: String(c.grams),
      kcal: String(c.kcal),
      protein: String(c.protein),
      carbs: String(c.carbs),
      fat: String(c.fat),
    });

  // Save an ingredient with directly-edited grams AND macros (each value as typed).
  const saveComponent = () => {
    if (!editingComp) return;
    setComponents((prev) =>
      prev.map((c, idx) =>
        idx === editingComp.index
          ? {
              ...c,
              grams: Math.max(0, num(editingComp.grams) || 0),
              kcal: Math.round(num(editingComp.kcal) || 0),
              protein: round1(num(editingComp.protein) || 0),
              carbs: round1(num(editingComp.carbs) || 0),
              fat: round1(num(editingComp.fat) || 0),
            }
          : c,
      ),
    );
    setEditingComp(null);
  };

  const submitNewFood = async () => {
    const nm = foodForm.name.trim();
    if (!nm || !session?.user?.id) return;
    setSavingFood(true);
    const res = await createFood(
      {
        name_mk: nm,
        category: 'друго',
        kcal_per_100: Math.round(num(foodForm.kcal) || 0),
        protein_per_100: round1(num(foodForm.p) || 0),
        carbs_per_100: round1(num(foodForm.c) || 0),
        fat_per_100: round1(num(foodForm.f) || 0),
      },
      session.user.id,
    );
    setSavingFood(false);
    if (res.success && res.food) {
      // Jump straight to the grams step with the new ingredient selected.
      setPicked(res.food);
      setResults([]);
      setQuery('');
      setFoodFormOpen(false);
      setFoodForm({ name: '', kcal: '', p: '', c: '', f: '' });
    } else {
      toast.error(res.error ?? 'Не успеа додавањето на храна.');
    }
  };

  const onPickImage = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImgPct(0);
    try {
      const scaled = await downscaleImage(file, 800);
      const res = await uploadToR2(scaled, 'thumbnail', setImgPct);
      if (res.success && res.url) setImageUrl(res.url);
      else toast.error(res.error ?? 'Прикачувањето не успеа.');
    } catch {
      toast.error('Прикачувањето не успеа.');
    } finally {
      setImgPct(null);
    }
  };

  const submitMeal = async () => {
    const nm = name.trim();
    if (!nm || components.length === 0 || !session?.user?.id) return;
    setSaving(true);
    const input = {
      name: nm,
      calories: Math.round(totals.kcal),
      protein_g: round1(totals.p),
      carbs_g: round1(totals.c),
      fat_g: round1(totals.f),
      components,
      prep_notes: prepNotes.trim() || null,
      category: category.trim() || null,
      image_url: imageUrl,
    };
    if (editingId) {
      const res = await updateMealTemplate(editingId, input);
      setSaving(false);
      if (res.success) {
        setAll((prev) => prev.map((m) => (m.id === editingId ? { ...m, ...input } : m)));
        setBuilderOpen(false);
      } else {
        toast.error(res.error ?? 'Не успеа измената.');
      }
      return;
    }
    const res = await createMealTemplate(input, session.user.id);
    setSaving(false);
    if (res.success && res.meal) {
      setAll((prev) => [res.meal as MealTemplate, ...prev]);
      setBuilderOpen(false);
    } else {
      toast.error(res.error ?? 'Не успеа зачувувањето.');
    }
  };

  const doDelete = async (m: MealTemplate) => {
    const res = await deleteMealTemplate(m.id);
    if (res.success) setAll((prev) => prev.filter((x) => x.id !== m.id));
    else toast.error(res.error ?? 'Не успеа бришењето.');
  };

  const showAddMissing = query.trim().length >= 2 && !searching && !picked && results.length === 0;

  const q = search.trim().toLowerCase();
  const filtered = q ? all.filter((m) => m.name.toLowerCase().includes(q)) : all;

  return (
    <aside className="mp-meals">
      <div className="mp-foods__head">
        <div className="mp-foods__title">Оброци</div>
        <div className="mp-foods__hint">Влечи во ќелија</div>
      </div>

      <div className="mp-foods__search">
        <Search size={14} className="mp-foods__searchicon" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Пребарај оброк…"
        />
      </div>

      <div className="mp-meals__list">
        {all.length === 0 && <div className="mp-foods__empty">Нема зачувани оброци.</div>}
        {all.length > 0 && filtered.length === 0 && (
          <div className="mp-foods__empty">Нема оброк за „{search.trim()}“.</div>
        )}
        {filtered.map((m) => (
          <div key={m.id} className="mp-meal-row">
            <DraggableMeal meal={m} onEdit={openEdit} />
            <IconButton
              size="sm"
              variant="danger"
              aria-label="Избриши"
              title="Избриши"
              onClick={() => setConfirmMeal(m)}
            >
              <Trash2 size={14} />
            </IconButton>
          </div>
        ))}
      </div>

      <button type="button" className="mp-foods__addbtn" onClick={openCreate}>
        <Plus size={15} /> Нов оброк
      </button>

      <Modal
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        title={editingId ? 'Измени оброк' : 'Нов оброк'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setBuilderOpen(false)}>
              Откажи
            </Button>
            <Button onClick={submitMeal} disabled={!name.trim() || components.length === 0 || saving}>
              {saving ? 'Се зачувува…' : 'Зачувај оброк'}
            </Button>
          </>
        }
      >
        <div className="mp-mealform">
          <label className="mp-field">
            <span className="mp-field__label">Име на оброк</span>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="пр. Пилешко со ориз"
            />
          </label>

          <label className="mp-field">
            <span className="mp-field__label">Категорија</span>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="незадолжително · пр. Пред тренинг — групира во библиотеката на клиентите"
            />
          </label>

          <label className="mp-field">
            <span className="mp-field__label">Начин на подготовка</span>
            <Textarea
              rows={3}
              value={prepNotes}
              onChange={(e) => setPrepNotes(e.target.value)}
              placeholder="пр. Изгрилувај ги пилешките гради 6–7 мин. од секоја страна. Свари го оризот 12 мин…"
            />
          </label>

          <div className="mp-field">
            <span className="mp-field__label">Слика на оброкот</span>
            {imageUrl ? (
              <div className="mp-mealimg">
                <img src={imageUrl} alt="Слика на оброкот" />
                <button
                  type="button"
                  className="mp-mealimg__remove"
                  onClick={() => setImageUrl(null)}
                  aria-label="Отстрани слика"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <label className={`mp-mealimg__pick${imgPct !== null ? ' mp-mealimg__pick--busy' : ''}`}>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={imgPct !== null}
                  onChange={(e) => {
                    void onPickImage(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <Plus size={14} />
                {imgPct !== null ? `Се прикачува… ${imgPct}%` : 'Додади слика'}
              </label>
            )}
          </div>

          <div className="mp-field__label" style={{ marginTop: 4 }}>
            Состојки
          </div>
          <div className="mp-comps">
            {components.length === 0 && (
              <div className="mp-comps__empty">Додади состојки подолу.</div>
            )}
            {components.map((c, i) =>
              editingComp?.index === i ? (
                <div key={i} className="mp-comp mp-comp--editing">
                  <div className="mp-comp__name">{c.name}</div>
                  <label className="mp-field">
                    <span className="mp-field__label">Грамажа (г)</span>
                    <Input
                      value={editingComp.grams}
                      inputMode="decimal"
                      autoFocus
                      onChange={(e) => setEditingComp({ ...editingComp, grams: e.target.value })}
                    />
                  </label>
                  <div className="mp-foodform__row">
                    <label className="mp-field">
                      <span className="mp-field__label">Калории</span>
                      <Input
                        value={editingComp.kcal}
                        inputMode="decimal"
                        onChange={(e) => setEditingComp({ ...editingComp, kcal: e.target.value })}
                      />
                    </label>
                    <label className="mp-field">
                      <span className="mp-field__label">Протеини (г)</span>
                      <Input
                        value={editingComp.protein}
                        inputMode="decimal"
                        onChange={(e) => setEditingComp({ ...editingComp, protein: e.target.value })}
                      />
                    </label>
                    <label className="mp-field">
                      <span className="mp-field__label">Јагл. (г)</span>
                      <Input
                        value={editingComp.carbs}
                        inputMode="decimal"
                        onChange={(e) => setEditingComp({ ...editingComp, carbs: e.target.value })}
                      />
                    </label>
                    <label className="mp-field">
                      <span className="mp-field__label">Масти (г)</span>
                      <Input
                        value={editingComp.fat}
                        inputMode="decimal"
                        onChange={(e) => setEditingComp({ ...editingComp, fat: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="u-row u-gap-sm">
                    <Button size="sm" onClick={saveComponent}>
                      Зачувај
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setEditingComp(null)}>
                      Откажи
                    </Button>
                  </div>
                </div>
              ) : (
                <div key={i} className="mp-comp">
                  <div className="mp-comp__body">
                    <div className="mp-comp__name">
                      {c.name} <span className="mp-comp__grams">{c.grams} г</span>
                    </div>
                    <div className="mp-comp__macros">
                      {c.kcal} кал · Б {c.protein} · Ј {c.carbs} · М {c.fat}
                    </div>
                  </div>
                  <IconButton
                    size="sm"
                    aria-label="Измени грамажа и макроа"
                    title="Измени грамажа и макроа"
                    onClick={() => openComponentEdit(i, c)}
                  >
                    <Pencil size={13} />
                  </IconButton>
                  <IconButton
                    size="sm"
                    variant="danger"
                    aria-label="Отстрани"
                    title="Отстрани"
                    onClick={() => removeComponent(i)}
                  >
                    <X size={14} />
                  </IconButton>
                </div>
              ),
            )}
          </div>

          {components.length > 0 && (
            <div className="mp-mealtotal">
              Вкупно: <strong>{Math.round(totals.kcal)} кал</strong> · Б {round1(totals.p)} · Ј{' '}
              {round1(totals.c)} · М {round1(totals.f)}
            </div>
          )}

          {/* ingredient picker */}
          <div className="mp-picker">
            {picked ? (
              <div className="mp-picker__chosen">
                <span className="mp-picker__name">{picked.name_mk}</span>
                <Input
                  value={grams}
                  inputMode="decimal"
                  onChange={(e) => setGrams(e.target.value)}
                  placeholder="грами"
                  style={{ width: 90 }}
                />
                <span className="mp-picker__unit">г</span>
                <Button size="sm" onClick={addComponent}>
                  Додади
                </Button>
                <IconButton size="sm" aria-label="Откажи" title="Откажи" onClick={resetPicker}>
                  <X size={14} />
                </IconButton>
              </div>
            ) : foodFormOpen ? (
              <div className="mp-foodform">
                <label className="mp-field">
                  <span className="mp-field__label">Име на состојка</span>
                  <Input
                    placeholder="пр. Пилешки гради"
                    value={foodForm.name}
                    onChange={(e) => setFoodForm({ ...foodForm, name: e.target.value })}
                  />
                </label>
                <p className="mp-foodform__hint">Вредности на 100 г</p>
                <div className="mp-foodform__row">
                  <label className="mp-field">
                    <span className="mp-field__label">Калории (кал)</span>
                    <Input
                      inputMode="decimal"
                      placeholder="0"
                      value={foodForm.kcal}
                      onChange={(e) => setFoodForm({ ...foodForm, kcal: e.target.value })}
                    />
                  </label>
                  <label className="mp-field">
                    <span className="mp-field__label">Протеини (г)</span>
                    <Input
                      inputMode="decimal"
                      placeholder="0"
                      value={foodForm.p}
                      onChange={(e) => setFoodForm({ ...foodForm, p: e.target.value })}
                    />
                  </label>
                  <label className="mp-field">
                    <span className="mp-field__label">Јаглехидрати (г)</span>
                    <Input
                      inputMode="decimal"
                      placeholder="0"
                      value={foodForm.c}
                      onChange={(e) => setFoodForm({ ...foodForm, c: e.target.value })}
                    />
                  </label>
                  <label className="mp-field">
                    <span className="mp-field__label">Масти (г)</span>
                    <Input
                      inputMode="decimal"
                      placeholder="0"
                      value={foodForm.f}
                      onChange={(e) => setFoodForm({ ...foodForm, f: e.target.value })}
                    />
                  </label>
                </div>
                <div className="u-row u-gap-sm">
                  <Button size="sm" onClick={submitNewFood} disabled={!foodForm.name.trim() || savingFood}>
                    {savingFood ? 'Се зачувува…' : 'Зачувај и додади'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setFoodFormOpen(false)}>
                    Откажи
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="mp-foods__search">
                  <Search size={14} className="mp-foods__searchicon" />
                  <Input
                    value={query}
                    onChange={(e) => runSearch(e.target.value)}
                    placeholder="Пребарај состојка…"
                  />
                </div>
                {searching && <div className="mp-foods__empty">Пребарување…</div>}
                {results.length > 0 && (
                  <div className="mp-picker__results">
                    {results.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="mp-picker__result"
                        onClick={() => {
                          setPicked(f);
                          setGrams('100');
                        }}
                      >
                        {f.name_mk} <small>{f.kcal_per_100} кал/100г</small>
                      </button>
                    ))}
                  </div>
                )}
                {showAddMissing && (
                  <button
                    type="button"
                    className="mp-foods__addmissing"
                    onClick={() => {
                      setFoodForm({ name: query.trim(), kcal: '', p: '', c: '', f: '' });
                      setFoodFormOpen(true);
                    }}
                  >
                    <Plus size={14} /> Додади „{query.trim()}“ како нова состојка
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmMeal != null}
        title="Избриши оброк"
        message={confirmMeal ? `Избриши „${confirmMeal.name}“?` : ''}
        onConfirm={() => {
          const m = confirmMeal;
          setConfirmMeal(null);
          if (m) void doDelete(m);
        }}
        onClose={() => setConfirmMeal(null)}
      />
    </aside>
  );
}

// --------------------- Droppable grid cell ---------------------

function DroppableCell({
  weekday,
  slot,
  children,
}: {
  weekday: number;
  slot: MealSlot;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: cellDropId(weekday, slot),
    data: { weekday, slot } satisfies CellDropData,
  });
  return (
    <div ref={setNodeRef} className={`mp-cell${isOver ? ' mp-cell--over' : ''}`}>
      {children}
    </div>
  );
}

// --------------------- Inline add / edit editor ---------------------

interface EditorProps {
  planId: string;
  weekday: number;
  slot: MealSlot;
  editItem: MealPlanItem | null;
  onAdd: (input: AddItemInput) => Promise<{ success: boolean; error?: string }>;
  onUpdate: (id: string, patch: Partial<MealPlanItem>) => Promise<{ success: boolean; error?: string }>;
  onClose: () => void;
}

function MealEditor({ planId, weekday, slot, editItem, onAdd, onUpdate, onClose }: EditorProps) {
  const [mode, setMode] = useState<'search' | 'manual'>(editItem ? 'manual' : 'search');

  // manual fields
  const [name, setName] = useState(editItem?.name ?? '');
  const [calories, setCalories] = useState(editItem ? String(editItem.calories) : '');
  const [protein, setProtein] = useState(editItem?.protein_g != null ? String(editItem.protein_g) : '');
  const [carbs, setCarbs] = useState(editItem?.carbs_g != null ? String(editItem.carbs_g) : '');
  const [fat, setFat] = useState(editItem?.fat_g != null ? String(editItem.fat_g) : '');
  const [notes, setNotes] = useState(editItem?.notes ?? '');
  // Bug (22 Aug 2026): this editor never had a field for prep_notes (the
  // coach's actual cooking instructions) — only "Белешка" (the separate,
  // short `notes` column). prep_notes only ever got set as a byproduct of
  // dragging a saved meal template into a slot (that flow copies it
  // correctly); once an item existed, neither this editor nor its mobile
  // equivalent could show or edit it again. Confirmed live: the "BETI"
  // plan's items have real prep_notes in the DB that this form was
  // silently unable to surface.
  const [prepNotes, setPrepNotes] = useState(editItem?.prep_notes ?? '');

  // food search
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [searching, setSearching] = useState(false);
  const [food, setFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState('100');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const runSearch = (q: string) => {
    setQuery(q);
    setFood(null);
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    timer.current = setTimeout(async () => {
      const rows = await searchFoods(q);
      setResults(rows);
      setSearching(false);
    }, 250);
  };

  const gramsN = num(grams);
  const validGrams = grams.trim() !== '' && Number.isFinite(gramsN) && gramsN > 0;
  const computed =
    food && validGrams
      ? {
          kcal: Math.round((food.kcal_per_100 * gramsN) / 100),
          protein: round1((food.protein_per_100 * gramsN) / 100),
          carbs: round1((food.carbs_per_100 * gramsN) / 100),
          fat: round1((food.fat_per_100 * gramsN) / 100),
        }
      : null;

  const clearManual = () => {
    setName('');
    setCalories('');
    setProtein('');
    setCarbs('');
    setFat('');
    setNotes('');
    setPrepNotes('');
    setError(null);
  };
  const clearFood = () => {
    setQuery('');
    setResults([]);
    setFood(null);
    setGrams('100');
    setError(null);
  };

  const parseMacro = (v: string): number | null | undefined => {
    if (!v.trim()) return undefined;
    const n = num(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  const submitManual = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Внесете име на оброкот.');
    const hasCal = calories.trim() !== '';
    const calN = num(calories);
    if (hasCal && (!Number.isFinite(calN) || calN < 0)) return setError('Важечки калории.');
    const p = parseMacro(protein);
    const c = parseMacro(carbs);
    const f = parseMacro(fat);
    if (p === null || c === null || f === null) return setError('Важечки грамови за макроата.');

    setError(null);
    setSaving(true);
    const payload = {
      name: trimmed,
      calories: hasCal ? Math.round(calN) : 0,
      protein_g: p ?? null,
      carbs_g: c ?? null,
      fat_g: f ?? null,
      notes: notes.trim() || null,
      prep_notes: prepNotes.trim() || null,
    };
    const res = editItem
      ? await onUpdate(editItem.id, payload)
      : await onAdd({ plan_id: planId, weekday, slot, ...payload });
    setSaving(false);
    if (!res.success) return setError(res.error ?? 'Неуспешно зачувување.');
    if (editItem) onClose();
    else clearManual();
  };

  const submitFood = async () => {
    if (!food || !computed) return setError('Изберете храна и важечки грамови.');
    setError(null);
    setSaving(true);
    const payload = {
      name: `${food.name_mk} ${grams.trim()} г`,
      calories: computed.kcal,
      protein_g: computed.protein,
      carbs_g: computed.carbs,
      fat_g: computed.fat,
    };
    const res = editItem
      ? await onUpdate(editItem.id, payload)
      : await onAdd({ plan_id: planId, weekday, slot, ...payload });
    setSaving(false);
    if (!res.success) return setError(res.error ?? 'Неуспешно зачувување.');
    if (editItem) onClose();
    else clearFood();
  };

  return (
    <div className="mp-add">
      {!editItem && (
        <div className="mp-add__seg">
          <Chip selected={mode === 'search'} onClick={() => setMode('search')}>
            Пребарај
          </Chip>
          <Chip selected={mode === 'manual'} onClick={() => setMode('manual')}>
            Рачно
          </Chip>
        </div>
      )}

      {mode === 'manual' ? (
        <>
          <label className="mp-field">
            <span className="mp-field__label">Име на оброк</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="пр. Утрински оброк" />
          </label>
          <label className="mp-field">
            <span className="mp-field__label">Калории (кал)</span>
            <Input
              value={calories}
              inputMode="decimal"
              onChange={(e) => setCalories(e.target.value)}
              placeholder="незадолжително"
            />
          </label>
          <div className="mp-add__macros">
            <label className="mp-field">
              <span className="mp-field__label">Протеини (г)</span>
              <Input value={protein} inputMode="decimal" onChange={(e) => setProtein(e.target.value)} placeholder="0" />
            </label>
            <label className="mp-field">
              <span className="mp-field__label">Јаглехидрати (г)</span>
              <Input value={carbs} inputMode="decimal" onChange={(e) => setCarbs(e.target.value)} placeholder="0" />
            </label>
            <label className="mp-field">
              <span className="mp-field__label">Масти (г)</span>
              <Input value={fat} inputMode="decimal" onChange={(e) => setFat(e.target.value)} placeholder="0" />
            </label>
          </div>
          <label className="mp-field">
            <span className="mp-field__label">Белешка</span>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="незадолжително" />
          </label>
          <label className="mp-field">
            <span className="mp-field__label">Начин на подготовка</span>
            <Textarea
              value={prepNotes}
              onChange={(e) => setPrepNotes(e.target.value)}
              placeholder="незадолжително · чекори за подготовка на оброкот"
              rows={3}
            />
          </label>
        </>
      ) : (
        <>
          {food ? (
            <div className="u-row u-between u-gap-sm">
              <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{food.name_mk}</span>
              <IconButton size="sm" aria-label="Промени" title="Промени" onClick={clearFood}>
                <X size={14} />
              </IconButton>
            </div>
          ) : (
            <>
              <Input value={query} onChange={(e) => runSearch(e.target.value)} placeholder="Пребарај храна…" />
              {query.trim().length >= 2 && (
                <div className="mp-add__results">
                  {searching && <div className="mp-add__result">Пребарување…</div>}
                  {!searching && results.length === 0 && (
                    <div className="mp-add__result">Нема резултати.</div>
                  )}
                  {results.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="mp-add__result"
                      onClick={() => {
                        setFood(f);
                        setGrams('100');
                      }}
                    >
                      {f.name_mk} <small>{f.kcal_per_100} кал/100г</small>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {food && (
            <>
              <Input value={grams} inputMode="decimal" onChange={(e) => setGrams(e.target.value)} placeholder="Грами" />
              {computed ? (
                <div className="mp-add__computed">
                  {computed.kcal} кал · П {computed.protein} · Ј {computed.carbs} · М {computed.fat}
                </div>
              ) : (
                <div className="mp-add__err">Внесете важечки грамови.</div>
              )}
            </>
          )}
        </>
      )}

      {error && <div className="mp-add__err">{error}</div>}

      <div className="mp-add__row">
        <Button
          size="sm"
          block
          disabled={saving || (mode === 'search' && !editItem && (!food || !computed))}
          onClick={mode === 'search' ? submitFood : submitManual}
        >
          {editItem ? 'Зачувај' : 'Додади'}
        </Button>
        <Button size="sm" variant="secondary" onClick={onClose}>
          {editItem ? 'Откажи' : 'Готово'}
        </Button>
      </div>
    </div>
  );
}

// ----------------------------- Page -----------------------------

const MealPlansPage = () => {
  const {
    plans,
    itemsFor,
    loading,
    createPlan,
    renamePlan,
    deletePlan,
    duplicatePlan,
    addItem,
    updateItem,
    deleteItem,
    copyDay,
    copyDayToAll,
    assignToClients,
  } = useMealPlanBuilder();

  const toast = useToast();
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [newPlanName, setNewPlanName] = useState('');
  const [creating, setCreating] = useState(false);

  // one open editor at a time
  const [editor, setEditor] = useState<{
    weekday: number;
    slot: MealSlot;
    itemId: string | null;
  } | null>(null);

  // copy-day controls
  const [copyFrom, setCopyFrom] = useState(0);
  const [copyTo, setCopyTo] = useState(1);

  // confirmation dialog (replaces window.confirm)
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // assign modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [checked, setChecked] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);

  // drag & drop
  const [dragFood, setDragFood] = useState<Food | null>(null);
  const [dragMeal, setDragMeal] = useState<MealTemplate | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? null,
    [plans, selectedPlanId],
  );

  // keep a valid selection
  useEffect(() => {
    if (selectedPlanId && plans.some((p) => p.id === selectedPlanId)) return;
    setSelectedPlanId(plans[0]?.id ?? null);
  }, [plans, selectedPlanId]);

  const planItems = selectedPlan ? itemsFor(selectedPlan.id) : [];

  const cellItems = useCallback(
    (weekday: number, slot: MealSlot) =>
      planItems
        .filter((i) => i.weekday === weekday && i.slot === slot)
        .sort((a, b) => a.sort_order - b.sort_order),
    [planItems],
  );

  const dayTotal = (weekday: number) =>
    planItems.filter((i) => i.weekday === weekday).reduce((s, i) => s + (i.calories || 0), 0);

  const handleCreate = async () => {
    const name = newPlanName.trim();
    if (!name) return;
    setCreating(true);
    const res = await createPlan(name);
    setCreating(false);
    if (res.success) setNewPlanName('');
    else toast.error(res.error ?? 'Не успеа креирањето.');
  };

  const handleRename = async (id: string, current: string) => {
    const next = window.prompt('Ново име на планот:', current);
    if (next == null || !next.trim() || next.trim() === current) return;
    const res = await renamePlan(id, next);
    if (!res.success) toast.error(res.error ?? 'Не успеа преименувањето.');
  };

  const handleDeletePlan = (id: string, name: string) => {
    setConfirmState({
      title: 'Избриши план',
      message: `Избриши го планот „${name}“ и сите негови оброци?`,
      onConfirm: () => {
        void (async () => {
          const res = await deletePlan(id);
          if (!res.success) return toast.error(res.error ?? 'Не успеа бришењето.');
          if (selectedPlanId === id) setSelectedPlanId(null);
        })();
      },
    });
  };

  const handleDuplicate = async (id: string) => {
    const res = await duplicatePlan(id);
    if (res.success && res.planId) setSelectedPlanId(res.planId);
    else toast.error(res.error ?? 'Не успеа копирањето.');
  };

  const handleCopyDay = () => {
    if (!selectedPlan) return;
    if (copyFrom === copyTo) return toast.error('Изворот и целта се исти.');
    const planId = selectedPlan.id;
    setConfirmState({
      title: 'Копирај ден',
      message: `Копирај ги оброците од ${DAYS_FULL_MK[copyFrom]} во ${DAYS_FULL_MK[copyTo]}? Постоечките во целниот ден ќе бидат заменети.`,
      confirmLabel: 'Копирај',
      danger: false,
      onConfirm: () => {
        void (async () => {
          const res = await copyDay(planId, copyFrom, copyTo);
          if (!res.success) toast.error(res.error ?? 'Не успеа копирањето.');
        })();
      },
    });
  };

  const handleCopyToAll = () => {
    if (!selectedPlan) return;
    const planId = selectedPlan.id;
    setConfirmState({
      title: 'Копирај ден',
      message: `Примени ги оброците од ${DAYS_FULL_MK[copyFrom]} на сите останати денови? Постоечките ќе бидат заменети.`,
      confirmLabel: 'Примени',
      danger: false,
      onConfirm: () => {
        void (async () => {
          const res = await copyDayToAll(planId, copyFrom);
          if (!res.success) toast.error(res.error ?? 'Не успеа копирањето.');
        })();
      },
    });
  };

  const handleDeleteItem = (item: MealPlanItem) => {
    setConfirmState({
      title: 'Избриши оброк',
      message: 'Избриши го оброкот?',
      onConfirm: () => {
        void (async () => {
          const res = await deleteItem(item.id);
          if (!res.success) toast.error(res.error ?? 'Не успеа бришењето.');
        })();
      },
    });
  };

  const handleDragStart = (e: DragStartEvent) => {
    setDragFood((e.active.data.current?.food as Food | undefined) ?? null);
    setDragMeal((e.active.data.current?.meal as MealTemplate | undefined) ?? null);
  };

  const clearDrag = () => {
    setDragFood(null);
    setDragMeal(null);
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    clearDrag();
    const { active, over } = e;
    if (!over || !selectedPlan) return;
    const cell = over.data.current as CellDropData | undefined;
    if (!cell) return;
    const food = active.data.current?.food as Food | undefined;
    const meal = active.data.current?.meal as MealTemplate | undefined;

    if (meal) {
      // Drop a whole saved meal → one row with its precomputed totals.
      const res = await addItem({
        plan_id: selectedPlan.id,
        weekday: cell.weekday,
        slot: cell.slot,
        name: meal.name,
        calories: meal.calories,
        protein_g: meal.protein_g,
        carbs_g: meal.carbs_g,
        fat_g: meal.fat_g,
        prep_notes: meal.prep_notes,
        image_url: meal.image_url,
        components: meal.components,
      });
      if (!res.success) toast.error(res.error ?? 'Не успеа додавањето.');
      return;
    }

    if (food) {
      // Drop = add the food at a default 100 g (per-100 macros used as-is).
      const res = await addItem({
        plan_id: selectedPlan.id,
        weekday: cell.weekday,
        slot: cell.slot,
        name: `${food.name_mk} 100 г`,
        calories: Math.round(food.kcal_per_100),
        protein_g: food.protein_per_100,
        carbs_g: food.carbs_per_100,
        fat_g: food.fat_per_100,
      });
      if (!res.success) toast.error(res.error ?? 'Не успеа додавањето.');
    }
  };

  const openAssign = async () => {
    if (!selectedPlan) return;
    setChecked([]);
    setAssignOpen(true);
    setClientsLoading(true);
    const { data, error } = (await supabase
      .from('profiles')
      .select('id, full_name, username')
      .eq('is_trainer', false)
      .order('full_name')) as { data: ClientRow[] | null; error: PostgrestError | null };
    setClientsLoading(false);
    if (error) return toast.error('Не успеа вчитувањето на клиентите.');
    setClients(data ?? []);
  };

  const handleAssign = async () => {
    if (!selectedPlan || checked.length === 0) return;
    setAssigning(true);
    const res = await assignToClients(selectedPlan.id, checked);
    setAssigning(false);
    if (res.success) {
      setAssignOpen(false);
      toast.success(`Планот е доделен на ${res.assigned} клиенти.`);
    } else {
      toast.error(res.error ?? 'Не успеа доделувањето.');
    }
  };

  // Render one week table for a subset of weekdays (we split Пон–Нед into two
  // stacked tables so the whole week fits without shrinking cells or scrolling).
  const renderWeekGrid = (days: number[]) => {
    if (!selectedPlan) return null;
    return (
      <div
        className="mp-grid"
        style={{ gridTemplateColumns: `92px repeat(${days.length}, minmax(116px, 1fr))` }}
      >
        <div className="mp-head mp-head__corner" />
        {days.map((w) => (
          <div key={w} className="mp-head">
            <div className="mp-head__day">{DAYS_SHORT_MK[w]}</div>
            <div className="mp-head__kcal">{dayTotal(w)} кал</div>
          </div>
        ))}

        {MEAL_SLOTS.map((slot) => (
          <div key={slot} style={{ display: 'contents' }}>
            <div className="mp-cell mp-slotlabel">{slot}</div>
            {days.map((w) => {
              const items = cellItems(w, slot);
              return (
                <DroppableCell key={`${slot}-${w}`} weekday={w} slot={slot}>
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="mp-item"
                      role="button"
                      tabIndex={0}
                      title="Кликни за измена"
                      onClick={() => setEditor({ weekday: w, slot, itemId: item.id })}
                    >
                      <IconButton
                        size="sm"
                        variant="danger"
                        className="mp-item__del"
                        aria-label="Избриши"
                        title="Избриши"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteItem(item);
                        }}
                      >
                        <Trash2 size={13} />
                      </IconButton>
                      <div className="mp-item__name">{item.name}</div>
                      <div className="mp-item__kcal">{item.calories} кал</div>
                    </div>
                  ))}
                </DroppableCell>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="page">
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={clearDrag}
      >
      <div className="mp-layout">
        {/* plan list */}
        <Card title="Планови" flush>
          <div className="mp-plist">
            {loading ? (
              <div className="u-col u-gap-sm" aria-label="Вчитување…">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} variant="block" height={44} />
                ))}
              </div>
            ) : plans.length === 0 ? (
              <EmptyState
                icon={<Utensils size={22} />}
                title="Нема планови"
                description="Креирај го првиот план подолу."
              />
            ) : (
              plans.map((p) => (
                <div
                  key={p.id}
                  className={`mp-prow${p.id === selectedPlanId ? ' mp-prow--active' : ''}`}
                >
                  <button
                    type="button"
                    className="mp-prow__body"
                    onClick={() => setSelectedPlanId(p.id)}
                  >
                    <div className="mp-prow__name">{p.name}</div>
                    <div className="mp-prow__meta">{itemsFor(p.id).length} оброци</div>
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="mp-newplan">
            <Input
              value={newPlanName}
              onChange={(e) => setNewPlanName(e.target.value)}
              placeholder="Име на нов план"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCreate();
              }}
            />
            <Button onClick={handleCreate} disabled={creating || !newPlanName.trim()}>
              Нов
            </Button>
          </div>
        </Card>

        {/* week grid */}
        <div className="u-col u-gap-lg">
          {!selectedPlan ? (
            <Card>
              <EmptyState
                icon={<Utensils size={22} />}
                title="Избери план"
                description="Избери план лево за да ја градиш неделата."
              />
            </Card>
          ) : (
            <>
              <div className="mp-toolbar">
                <div className="mp-toolbar__group">
                  <span className="mp-toolbar__label">Копирај од</span>
                  <Select
                    size="sm"
                    value={copyFrom}
                    onChange={(e) => setCopyFrom(Number(e.target.value))}
                  >
                    {WEEKDAYS.map((w) => (
                      <option key={w} value={w}>
                        {DAYS_FULL_MK[w]}
                      </option>
                    ))}
                  </Select>
                  <span className="mp-toolbar__label">во</span>
                  <Select
                    size="sm"
                    value={copyTo}
                    onChange={(e) => setCopyTo(Number(e.target.value))}
                  >
                    {WEEKDAYS.map((w) => (
                      <option key={w} value={w}>
                        {DAYS_FULL_MK[w]}
                      </option>
                    ))}
                  </Select>
                  <Button variant="secondary" size="sm" onClick={handleCopyDay}>
                    Копирај ден
                  </Button>
                  <Button variant="ghost" size="sm" onClick={handleCopyToAll}>
                    На сите денови
                  </Button>
                </div>
                <div className="mp-toolbar__group u-grow" style={{ justifyContent: 'flex-end' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Pencil size={15} />}
                    onClick={() => handleRename(selectedPlan.id, selectedPlan.name)}
                  >
                    Преименувај
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Trash2 size={15} />}
                    onClick={() => handleDeletePlan(selectedPlan.id, selectedPlan.name)}
                  >
                    Избриши
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<CopyPlus size={15} />}
                    onClick={() => handleDuplicate(selectedPlan.id)}
                  >
                    Дуплирај план
                  </Button>
                  <Button size="sm" leftIcon={<Users size={15} />} onClick={openAssign}>
                    Додели на клиенти
                  </Button>
                </div>
              </div>

              <div className="mp-workarea">
                <div className="mp-weeks">{renderWeekGrid(WEEKDAYS)}</div>
                <MealsSidebar />
              </div>
            </>
          )}
        </div>
      </div>

      {selectedPlan && <FoodsSidebar />}

      <DragOverlay dropAnimation={null}>
        {dragMeal ? (
          <div className="mp-meal mp-meal--overlay">
            <GripVertical size={13} className="mp-meal__grip" />
            <div className="mp-meal__body">
              <div className="mp-meal__name">{dragMeal.name}</div>
              <div className="mp-meal__meta">{dragMeal.calories} кал</div>
            </div>
          </div>
        ) : dragFood ? (
          <div className="mp-food mp-food--overlay">
            <GripVertical size={13} className="mp-food__grip" />
            <div className="mp-food__body">
              <div className="mp-food__name">{dragFood.name_mk}</div>
              <div className="mp-food__meta">{dragFood.kcal_per_100} кал/100г</div>
            </div>
          </div>
        ) : null}
      </DragOverlay>
      </DndContext>

      {/* assign modal */}
      <Modal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        title="Додели на клиенти"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssignOpen(false)}>
              Откажи
            </Button>
            <Button onClick={handleAssign} disabled={assigning || checked.length === 0}>
              {assigning ? 'Се доделува…' : `Додели${checked.length ? ` (${checked.length})` : ''}`}
            </Button>
          </>
        }
      >
        {selectedPlan && (
          <p className="u-muted" style={{ marginBottom: 'var(--space-md)' }}>
            Изберете клиенти за „{selectedPlan.name}“. Претходниот активен план на секој клиент ќе
            се деактивира.
          </p>
        )}
        {clientsLoading ? (
          <Spinner center label="Вчитување…" />
        ) : clients.length === 0 ? (
          <p className="u-muted">Нема клиенти.</p>
        ) : (
          <div className="mp-clientlist">
            {clients.map((c) => {
              const label = c.full_name?.trim() || `@${c.username}`;
              const on = checked.includes(c.id);
              return (
                <label key={c.id} className="mp-client">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      setChecked((prev) =>
                        prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                      )
                    }
                  />
                  <span className="mp-client__name">{label}</span>
                </label>
              );
            })}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmState != null}
        title={confirmState?.title}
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

      {/* meal edit popup · opens when a meal card is clicked */}
      {selectedPlan && editor && editor.itemId && (() => {
        const editItem = planItems.find((i) => i.id === editor.itemId);
        if (!editItem) return null;
        return (
          <Modal open onClose={() => setEditor(null)} title="Измени оброк">
            <MealEditor
              planId={selectedPlan.id}
              weekday={editor.weekday}
              slot={editor.slot}
              editItem={editItem}
              onAdd={addItem}
              onUpdate={updateItem}
              onClose={() => setEditor(null)}
            />
          </Modal>
        );
      })()}
    </div>
  );
};

export default MealPlansPage;
