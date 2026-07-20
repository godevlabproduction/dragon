/**
 * Gamification: levels + achievement catalog.
 * Stats come from the get_gamification RPC (supabase/phase2b_gamification.sql);
 * the XP formula lives there — this file only maps XP → levels and
 * stats → badges. Keep threshold copy in sync with the RPC comment.
 */

import {
  Dumbbell,
  Flame,
  Zap,
  Trophy,
  Weight,
  Mountain,
  CalendarCheck,
  CalendarRange,
  Send,
  MessageCircle,
  Heart,
  Users,
  Scale,
  Sunrise,
  LucideIcon,
} from 'lucide-react-native';

export interface GamificationStats {
  workouts_count: number;
  total_kg: number;
  weight_entries: number;
  early_workouts: number;
  posts_count: number;
  comments_count: number;
  likes_received: number;
  friends_count: number;
  current_streak_weeks: number;
  best_streak_weeks: number;
  xp: number;
}

// ---------- Levels ----------

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  /** XP where this level starts */
  floor: number;
  /** XP needed for the next level; null at max level */
  ceiling: number | null;
  /** 0..1 progress toward the next level */
  progress: number;
}

const LEVELS: { title: string; xp: number }[] = [
  { title: 'Почетник', xp: 0 },
  { title: 'Аматер', xp: 300 },
  { title: 'Борец', xp: 800 },
  { title: 'Атлет', xp: 1600 },
  { title: 'Воин', xp: 2800 },
  { title: 'Ѕвер', xp: 4500 },
  { title: 'Шампион', xp: 7000 },
  { title: 'Змеј', xp: 10000 },
];

export const levelForXp = (xp: number): LevelInfo => {
  let idx = 0;
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].xp) {
      idx = i;
      break;
    }
  }
  const floor = LEVELS[idx].xp;
  const ceiling = idx + 1 < LEVELS.length ? LEVELS[idx + 1].xp : null;
  return {
    level: idx + 1,
    title: LEVELS[idx].title,
    xp,
    floor,
    ceiling,
    progress: ceiling === null ? 1 : Math.min(1, (xp - floor) / (ceiling - floor)),
  };
};

// ---------- Achievements ----------

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** current / target, for the progress caption */
  progress: (s: GamificationStats) => { current: number; target: number };
}

export const isUnlocked = (a: Achievement, s: GamificationStats): boolean => {
  const { current, target } = a.progress(s);
  return current >= target;
};

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_workout',
    title: 'Прв чекор',
    description: 'Завршете го првиот тренинг',
    icon: Dumbbell,
    progress: s => ({ current: s.workouts_count, target: 1 }),
  },
  {
    id: 'workouts_10',
    title: 'Загреан',
    description: '10 завршени тренинзи',
    icon: Flame,
    progress: s => ({ current: s.workouts_count, target: 10 }),
  },
  {
    id: 'workouts_50',
    title: 'Машина',
    description: '50 завршени тренинзи',
    icon: Zap,
    progress: s => ({ current: s.workouts_count, target: 50 }),
  },
  {
    id: 'workouts_100',
    title: 'Непобедлив',
    description: '100 завршени тренинзи',
    icon: Trophy,
    progress: s => ({ current: s.workouts_count, target: 100 }),
  },
  {
    id: 'kg_10k',
    title: 'Десет тони',
    description: '10.000 кг подигнати вкупно',
    icon: Weight,
    progress: s => ({ current: s.total_kg, target: 10000 }),
  },
  {
    id: 'kg_100k',
    title: 'Планина',
    description: '100.000 кг подигнати вкупно',
    icon: Mountain,
    progress: s => ({ current: s.total_kg, target: 100000 }),
  },
  {
    id: 'streak_3',
    title: 'Три по ред',
    description: '3 недели тренинг по ред',
    icon: CalendarCheck,
    progress: s => ({ current: s.best_streak_weeks, target: 3 }),
  },
  {
    id: 'streak_8',
    title: 'Навика од челик',
    description: '8 недели тренинг по ред',
    icon: CalendarRange,
    progress: s => ({ current: s.best_streak_weeks, target: 8 }),
  },
  {
    id: 'first_post',
    title: 'Прва објава',
    description: 'Споделете објава во заедницата',
    icon: Send,
    progress: s => ({ current: s.posts_count, target: 1 }),
  },
  {
    id: 'comments_10',
    title: 'Мотиватор',
    description: '10 коментари на туѓи објави',
    icon: MessageCircle,
    progress: s => ({ current: s.comments_count, target: 10 }),
  },
  {
    id: 'likes_25',
    title: 'Популарен',
    description: '25 лајкови на вашите објави',
    icon: Heart,
    progress: s => ({ current: s.likes_received, target: 25 }),
  },
  {
    id: 'friends_5',
    title: 'Екипа',
    description: '5 пријатели во апликацијата',
    icon: Users,
    progress: s => ({ current: s.friends_count, target: 5 }),
  },
  {
    id: 'weigh_10',
    title: 'Дисциплина',
    description: '10 мерења на тежина',
    icon: Scale,
    progress: s => ({ current: s.weight_entries, target: 10 }),
  },
  {
    id: 'early_bird',
    title: 'Рано птиче',
    description: 'Тренинг пред 7 наутро',
    icon: Sunrise,
    progress: s => ({ current: s.early_workouts, target: 1 }),
  },
];
