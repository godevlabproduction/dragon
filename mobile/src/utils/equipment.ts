/**
 * The exercise catalog stores equipment partly in English and partly in
 * Macedonian · one Macedonian name per kind, the same words the catalog uses.
 */
const EQUIPMENT_MK: Record<string, string> = {
  'body weight': 'Без опрема',
  barbell: 'Шипка',
  dumbbell: 'Тегови',
  cable: 'Кабел',
  machine: 'Машина',
  'leverage machine': 'Машина',
  'smith machine': 'Smith машина',
  band: 'Ластик',
  'resistance band': 'Ластик',
  kettlebell: 'Кетлбел',
  'medicine ball': 'Медицинска топка',
  'exercise ball': 'Топка за вежбање',
  'bosu ball': 'Босу топка',
  'battle rope': 'Јаже',
  'trap bar': 'Трап шипка',
  'hex bar': 'Трап шипка',
  sled: 'Санка',
  assisted: 'Со помош',
  trx: 'TRX',
  vipr: 'ViPR',
};

export const equipmentLabel = (equipment: string | null | undefined): string | null =>
  equipment ? EQUIPMENT_MK[equipment.trim().toLowerCase()] ?? equipment : null;
