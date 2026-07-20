-- Sample Exercises for Testing
-- Run this in Supabase SQL Editor
-- Replace 'YOUR_TRAINER_ID' with your actual trainer user ID from the profiles table

-- First, let's get your trainer ID (run this first to see your ID):
-- SELECT id FROM profiles WHERE is_trainer = true;

-- Then use that ID in the INSERT below (using '5591be0b-13aa-49a3-8aeb-639deb54af98' from earlier):
INSERT INTO exercises (name_en, name_mk, description_mk, muscle_groups, difficulty, youtube_url, is_starter_exercise, created_by) VALUES
('Push Up', 'Склекување', 'Основна вежба за гради, рамена и трицепси. Одлична за почетници.', ARRAY['Гради', 'Рамена', 'Раце'], 'beginner', 'https://www.youtube.com/watch?v=IODxDxX7oi4', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Squat', 'Чучење', 'Основна вежба за нозе и глутеус. Јакне долниот дел од телото.', ARRAY['Нозе', 'Глутеус'], 'beginner', 'https://www.youtube.com/watch?v=aClxtDcdpsQ', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Plank', 'Планк', 'Статична вежба за јакнење на стомакот и централниот дел.', ARRAY['Стомак'], 'beginner', 'https://www.youtube.com/watch?v=pSHjTRCQxIw', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Dumbbell Curl', 'Бицепс со тегови', 'Изолациона вежба за бицепси со тегови.', ARRAY['Раце'], 'beginner', 'https://www.youtube.com/watch?v=ykJmrZ5v0Oo', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Lunges', 'Искечки', 'Вежба за нозе која развива рамнотежа и сила.', ARRAY['Нозе', 'Глутеус'], 'beginner', 'https://www.youtube.com/watch?v=QOVaHwm-Q6U', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Bench Press', 'Лежење со шипка', 'Основна вежба за гради, користи шипка или тегови.', ARRAY['Гради', 'Рамена', 'Раце'], 'intermediate', 'https://www.youtube.com/watch?v=rT7DgCr-3pg', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Pull Up', 'Подигање', 'Напредна вежба за грб и бицепси.', ARRAY['Грб', 'Раце'], 'advanced', 'https://www.youtube.com/watch?v=eGo4IYlbE5g', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Deadlift', 'Мртва дигање', 'Комплексна вежба за целото тело, фокус на грб и нозе.', ARRAY['Грб', 'Нозе', 'Глутеус'], 'intermediate', 'https://www.youtube.com/watch?v=ytGaGIn3SjE', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Shoulder Press', 'Притисок за рамена', 'Вежба за развој на рамена со тегови или шипка.', ARRAY['Рамена', 'Раце'], 'beginner', 'https://www.youtube.com/watch?v=qEwKCR5JCog', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Crunches', 'Склекнувања за стомак', 'Класична вежба за абдоминални мускули.', ARRAY['Стомак'], 'beginner', 'https://www.youtube.com/watch?v=Xyd_fa5zoEU', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Running', 'Трчање', 'Кардио вежба за издржливост и калории.', ARRAY['Кардио'], 'beginner', 'https://www.youtube.com/watch?v=brFHyOtTwH4', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Bicep Cable Curl', 'Бицепс на кабел', 'Изолациона вежба за бицепси користејќи кабел машина.', ARRAY['Раце'], 'intermediate', 'https://www.youtube.com/watch?v=soxrZlIl35U', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Lat Pulldown', 'Повлекување од горе', 'Вежба за грб користејќи кабел машина.', ARRAY['Грб'], 'beginner', 'https://www.youtube.com/watch?v=CAwf7n6Luuc', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Leg Press', 'Притисок за нозе', 'Машинска вежба за нозе, безбедна за почетници.', ARRAY['Нозе', 'Глутеус'], 'beginner', 'https://www.youtube.com/watch?v=IZxyjW7MPJQ', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Dips', 'Спуштања', 'Напредна вежба за гради и трицепси.', ARRAY['Гради', 'Раце'], 'advanced', 'https://www.youtube.com/watch?v=2z8JmcrW-As', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Burpees', 'Берпис', 'Кардио вежба за целото тело, високо интензивна.', ARRAY['Кардио'], 'intermediate', 'https://www.youtube.com/watch?v=TU8QYVW0gDU', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Russian Twist', 'Руски твист', 'Вежба за коси абдоминални мускули.', ARRAY['Стомак'], 'intermediate', 'https://www.youtube.com/watch?v=wkD8rjkodUI', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Mountain Climbers', 'Планинари', 'Кардио и кор вежба, одлична за загревање.', ARRAY['Кардио', 'Стомак'], 'beginner', 'https://www.youtube.com/watch?v=nmwgirgXLYM', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Tricep Dips', 'Трицепс спуштања', 'Вежба за трицепси користејќи клупа.', ARRAY['Раце'], 'beginner', 'https://www.youtube.com/watch?v=6kALZikXxLc', true, '5591be0b-13aa-49a3-8aeb-639deb54af98'),
('Jump Rope', 'Скокање врв', 'Кардио вежба за издржливост и координација.', ARRAY['Кардио'], 'beginner', 'https://www.youtube.com/watch?v=FJmRQ5iTXKE', true, '5591be0b-13aa-49a3-8aeb-639deb54af98');
