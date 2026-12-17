import type { Exercise, MuscleGroup } from './types';

export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps',
  quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Core',
};
export const MUSCLES = Object.keys(MUSCLE_LABEL) as MuscleGroup[];

type Def = Omit<Exercise, 'id'> & { id: string };

const e = (
  id: string, name: string, muscle: MuscleGroup, secondary: MuscleGroup[],
  equipment: Exercise['equipment'], compound: boolean, steps: string[], tips: string,
): Def => ({ id, name, muscle, secondary, equipment, compound, steps, tips });

export const EXERCISE_LIBRARY: Def[] = [
  // CHEST
  e('bench-press', 'Barbell Bench Press', 'chest', ['triceps', 'shoulders'], 'barbell', true, [
    'Lie on the bench with eyes under the bar, feet flat and shoulder blades squeezed together.',
    'Grip slightly wider than shoulder width, unrack and hold the bar over your shoulders.',
    'Lower under control to the lower chest, elbows roughly 45–70° from your torso.',
    'Press up and slightly back until the arms are straight, keeping your upper back tight.',
  ], 'Keep a slight arch and your glutes on the bench. Use a spotter or safety arms for heavy sets.'),
  e('incline-db-press', 'Incline Dumbbell Press', 'chest', ['shoulders', 'triceps'], 'dumbbell', true, [
    'Set the bench to 30–45° and sit back with a dumbbell on each thigh.',
    'Kick the weights up and hold them over your upper chest, palms forward.',
    'Lower until you feel a stretch in the upper chest, elbows slightly tucked.',
    'Press up and slightly together without clanging the dumbbells.',
  ], 'A lower incline (30°) keeps more emphasis on the chest and less on the front delts.'),
  e('db-bench-press', 'Dumbbell Bench Press', 'chest', ['triceps', 'shoulders'], 'dumbbell', true, [
    'Lie flat holding the dumbbells over your chest with arms extended.',
    'Lower them to the sides of your chest with a controlled 2–3 second descent.',
    'Press back up, bringing the dumbbells over the chest.',
  ], 'Dumbbells allow a deeper stretch than a barbell — use it, but stay pain-free.'),
  e('chest-fly', 'Cable Chest Fly', 'chest', ['shoulders'], 'cable', false, [
    'Set both pulleys at chest height and step forward into a split stance.',
    'With a soft bend in the elbows, open your arms wide until the chest stretches.',
    'Bring the handles together in front of the chest by squeezing the pecs.',
  ], 'Keep the elbow angle fixed — this is a hug, not a press.'),
  e('push-up', 'Push-Up', 'chest', ['triceps', 'shoulders', 'core'], 'bodyweight', true, [
    'Hands slightly wider than shoulders, body in a straight line from head to heels.',
    'Lower your chest to just above the floor, elbows about 45° from the body.',
    'Push the floor away until arms are straight.',
  ], 'Elevate your hands to make it easier, or your feet to make it harder.'),
  e('dips', 'Chest Dips', 'chest', ['triceps', 'shoulders'], 'bodyweight', true, [
    'Support yourself on parallel bars with arms locked.',
    'Lean the torso slightly forward and lower until the shoulders are just below the elbows.',
    'Press back up to the start.',
  ], 'Stop the descent if you feel discomfort at the front of the shoulder.'),
  e('machine-chest-press', 'Machine Chest Press', 'chest', ['triceps', 'shoulders'], 'machine', true, [
    'Adjust the seat so the handles line up with mid-chest.',
    'Press the handles forward until the arms are nearly straight.',
    'Return slowly until you feel a stretch in the chest.',
  ], 'Great for safely training close to failure without a spotter.'),

  // BACK
  e('deadlift', 'Deadlift', 'back', ['hamstrings', 'glutes', 'core'], 'barbell', true, [
    'Stand with mid-foot under the bar, feet hip-width apart.',
    'Hinge down and grip the bar just outside your legs; shins touch the bar.',
    'Brace your core, pull the slack out of the bar and flatten your back.',
    'Push the floor away and stand tall, keeping the bar against your legs.',
    'Return the bar by hinging at the hips first, then bending the knees.',
  ], 'Never round your lower back under load. Brace before every rep.'),
  e('pull-up', 'Pull-Up', 'back', ['biceps', 'core'], 'bodyweight', true, [
    'Hang from the bar with an overhand grip slightly wider than shoulders.',
    'Pull your shoulder blades down, then pull your chest towards the bar.',
    'Lower all the way to a dead hang with control.',
  ], 'Use an assistance band or machine until you can do 5 clean reps.'),
  e('lat-pulldown', 'Lat Pulldown', 'back', ['biceps'], 'cable', true, [
    'Sit with thighs under the pads and grip the bar wider than shoulders.',
    'Pull the bar to the upper chest, driving the elbows down and back.',
    'Let the bar rise slowly until arms are fully extended.',
  ], 'Avoid leaning back excessively — a slight lean is enough.'),
  e('barbell-row', 'Barbell Row', 'back', ['biceps', 'hamstrings', 'core'], 'barbell', true, [
    'Hinge forward to about 45° with a flat back, bar hanging at arm length.',
    'Row the bar to your lower ribs, squeezing the shoulder blades together.',
    'Lower under control without letting your torso rise.',
  ], 'If your lower back fatigues first, switch to a chest-supported row.'),
  e('db-row', 'One-Arm Dumbbell Row', 'back', ['biceps'], 'dumbbell', true, [
    'Place one knee and hand on a bench, back flat.',
    'Row the dumbbell towards your hip, elbow close to your side.',
    'Lower until the arm is straight and the lat is stretched.',
  ], 'Think "elbow to hip" rather than "hand to chest".'),
  e('seated-cable-row', 'Seated Cable Row', 'back', ['biceps'], 'cable', true, [
    'Sit tall with feet on the platform and a slight knee bend.',
    'Pull the handle to your stomach while squeezing the shoulder blades.',
    'Return forward with control, letting the shoulders reach.',
  ], 'Keep your torso still; the movement comes from the arms and shoulder blades.'),
  e('face-pull', 'Face Pull', 'shoulders', ['back'], 'cable', false, [
    'Set a rope attachment at upper chest height.',
    'Pull the rope towards your face, separating the hands and rotating the shoulders outward.',
    'Pause, then return slowly.',
  ], 'Excellent for shoulder health — use a light weight and high reps.'),

  // SHOULDERS
  e('ohp', 'Overhead Press', 'shoulders', ['triceps', 'core'], 'barbell', true, [
    'Stand with the bar on your front shoulders, grip just outside shoulder width.',
    'Brace your core and glutes, then press the bar straight overhead.',
    'Move your head back slightly to let the bar pass, then push it through at the top.',
    'Lower back to the shoulders under control.',
  ], 'Do not lean back excessively — squeeze your glutes to protect the lower back.'),
  e('db-shoulder-press', 'Seated Dumbbell Shoulder Press', 'shoulders', ['triceps'], 'dumbbell', true, [
    'Sit on an upright bench with dumbbells at shoulder height.',
    'Press overhead until the arms are almost straight.',
    'Lower to ear level with control.',
  ], 'Keep your back against the pad and ribs down.'),
  e('lateral-raise', 'Lateral Raise', 'shoulders', [], 'dumbbell', false, [
    'Stand holding dumbbells by your sides, slight bend in the elbows.',
    'Raise the arms out to the sides until they are parallel to the floor.',
    'Lower slowly over 2–3 seconds.',
  ], 'Lead with the elbows and keep the weight light enough to avoid shrugging.'),
  e('rear-delt-fly', 'Rear Delt Fly', 'shoulders', ['back'], 'dumbbell', false, [
    'Hinge forward with a flat back holding light dumbbells.',
    'Raise the arms out to the sides, leading with the elbows.',
    'Lower with control.',
  ], 'Think about pushing the dumbbells away to the walls, not squeezing the shoulder blades.'),

  // ARMS
  e('barbell-curl', 'Barbell Curl', 'biceps', [], 'barbell', false, [
    'Stand holding the bar with an underhand grip at shoulder width.',
    'Curl the bar up while keeping the elbows by your sides.',
    'Lower slowly to full extension.',
  ], 'No swinging — if you need momentum, the weight is too heavy.'),
  e('db-curl', 'Dumbbell Curl', 'biceps', [], 'dumbbell', false, [
    'Hold dumbbells by your sides, palms facing forward.',
    'Curl them up, turning the pinky slightly upwards at the top.',
    'Lower all the way down with control.',
  ], 'Alternate arms or curl together — both work.'),
  e('hammer-curl', 'Hammer Curl', 'biceps', [], 'dumbbell', false, [
    'Hold dumbbells with palms facing each other.',
    'Curl up keeping the neutral grip.',
    'Lower with control.',
  ], 'Also trains the brachialis and forearms.'),
  e('triceps-pushdown', 'Triceps Pushdown', 'triceps', [], 'cable', false, [
    'Grip a rope or bar at a high pulley, elbows pinned to your sides.',
    'Extend your elbows until the arms are straight.',
    'Return until the forearms are just above parallel.',
  ], 'Only the forearms should move.'),
  e('skullcrusher', 'EZ-Bar Skullcrusher', 'triceps', [], 'barbell', false, [
    'Lie on a bench holding an EZ bar over your chest.',
    'Bend the elbows to lower the bar towards your forehead or just behind the head.',
    'Extend the arms back to the start.',
  ], 'Letting the bar travel slightly behind the head increases the long-head stretch.'),
  e('overhead-triceps', 'Overhead Triceps Extension', 'triceps', [], 'dumbbell', false, [
    'Hold one dumbbell overhead with both hands.',
    'Lower it behind your head by bending the elbows.',
    'Extend back up, keeping the elbows pointing forward.',
  ], 'Brace your core to avoid arching the lower back.'),
  e('close-grip-bench', 'Close-Grip Bench Press', 'triceps', ['chest', 'shoulders'], 'barbell', true, [
    'Set up as for a bench press with hands about shoulder width apart.',
    'Lower the bar to the lower chest, elbows closer to the body.',
    'Press back up.',
  ], 'Hands too close stresses the wrists — shoulder width is enough.'),

  // LEGS
  e('back-squat', 'Barbell Back Squat', 'quads', ['glutes', 'hamstrings', 'core'], 'barbell', true, [
    'Place the bar on your upper back and step out with feet about shoulder width.',
    'Brace your core, then sit down and back, knees tracking over your toes.',
    'Descend until the hips are at or below knee height, if mobility allows.',
    'Drive up through the whole foot, keeping the chest up.',
  ], 'Use safety pins in a rack. Depth should be pain-free and controlled.'),
  e('front-squat', 'Front Squat', 'quads', ['glutes', 'core'], 'barbell', true, [
    'Rack the bar on your front shoulders with elbows high.',
    'Squat down keeping the torso upright.',
    'Drive up, leading with the elbows.',
  ], 'A cross-arm grip is fine if wrist mobility is limited.'),
  e('goblet-squat', 'Goblet Squat', 'quads', ['glutes', 'core'], 'dumbbell', true, [
    'Hold a dumbbell or kettlebell vertically at your chest.',
    'Squat down between your knees keeping the chest tall.',
    'Stand up by pushing the floor away.',
  ], 'Perfect for learning squat technique.'),
  e('leg-press', 'Leg Press', 'quads', ['glutes'], 'machine', true, [
    'Sit with your back flat on the pad and feet shoulder-width on the platform.',
    'Lower the platform until the knees reach about 90° or deeper without the hips lifting.',
    'Press back up without locking the knees hard.',
  ], 'Higher foot placement shifts emphasis to glutes and hamstrings.'),
  e('bulgarian-split-squat', 'Bulgarian Split Squat', 'quads', ['glutes'], 'dumbbell', true, [
    'Place the top of your rear foot on a bench behind you.',
    'Lower straight down until the back knee nearly touches the floor.',
    'Drive up through the front foot.',
  ], 'A slight forward lean targets the glutes more.'),
  e('lunge', 'Walking Lunge', 'quads', ['glutes', 'hamstrings'], 'dumbbell', true, [
    'Hold dumbbells by your sides and step forward.',
    'Lower until both knees are around 90°.',
    'Push off and step through into the next lunge.',
  ], 'Keep steps long enough that the front heel stays down.'),
  e('leg-extension', 'Leg Extension', 'quads', [], 'machine', false, [
    'Sit with the pad on your lower shins and knees aligned with the machine pivot.',
    'Extend the knees until the legs are straight.',
    'Lower slowly.',
  ], 'Pause briefly at the top for a stronger contraction.'),
  e('rdl', 'Romanian Deadlift', 'hamstrings', ['glutes', 'back'], 'barbell', true, [
    'Stand holding the bar at hip level, knees softly bent.',
    'Push the hips back and slide the bar down your thighs with a flat back.',
    'Stop when you feel a strong hamstring stretch, usually just below the knees.',
    'Drive the hips forward to stand up.',
  ], 'The knees barely bend more during the rep — it is a hip hinge.'),
  e('leg-curl', 'Lying Leg Curl', 'hamstrings', [], 'machine', false, [
    'Lie face down with the pad just above your heels.',
    'Curl the heels towards your glutes.',
    'Lower with control.',
  ], 'Keep the hips pressed into the pad.'),
  e('hip-thrust', 'Barbell Hip Thrust', 'glutes', ['hamstrings'], 'barbell', true, [
    'Sit with your upper back against a bench, bar over your hips (use a pad).',
    'Plant your feet so the shins are vertical at the top.',
    'Drive the hips up until the body is straight from shoulders to knees.',
    'Squeeze the glutes, then lower.',
  ], 'Tuck the chin and keep the ribs down to avoid overarching.'),
  e('glute-bridge', 'Glute Bridge', 'glutes', ['hamstrings'], 'bodyweight', false, [
    'Lie on your back with knees bent and feet flat.',
    'Lift the hips until they are in line with your knees and shoulders.',
    'Lower slowly.',
  ], 'Add a dumbbell on the hips for progression.'),
  e('calf-raise', 'Standing Calf Raise', 'calves', [], 'machine', false, [
    'Stand with the balls of your feet on a step or platform.',
    'Lower the heels for a deep stretch.',
    'Rise as high as possible onto your toes, pause, then lower.',
  ], 'Use a full range of motion and a 1–2 second pause at the bottom.'),
  e('seated-calf-raise', 'Seated Calf Raise', 'calves', [], 'machine', false, [
    'Sit with the pad on your lower thighs and the balls of your feet on the platform.',
    'Lower the heels, then press up as high as you can.',
  ], 'Targets the soleus muscle.'),

  // CORE
  e('plank', 'Plank', 'core', ['shoulders'], 'bodyweight', false, [
    'Support yourself on forearms and toes with the body in a straight line.',
    'Brace the abs and squeeze the glutes.',
    'Hold for time while breathing steadily.',
  ], 'Log the hold time in seconds as "reps" and 0 kg as weight.'),
  e('hanging-leg-raise', 'Hanging Leg Raise', 'core', [], 'bodyweight', false, [
    'Hang from a pull-up bar.',
    'Raise the legs by curling the pelvis up.',
    'Lower slowly without swinging.',
  ], 'Bend the knees to make it easier.'),
  e('cable-crunch', 'Cable Crunch', 'core', [], 'cable', false, [
    'Kneel facing a high pulley holding a rope by your head.',
    'Crunch down by flexing the spine, bringing elbows towards the knees.',
    'Return slowly.',
  ], 'The hips should stay still; the movement is in the spine.'),
  e('ab-wheel', 'Ab Wheel Rollout', 'core', ['shoulders'], 'bodyweight', false, [
    'Kneel holding an ab wheel below your shoulders.',
    'Roll forward slowly while keeping the lower back neutral.',
    'Pull back to the start using your abs.',
  ], 'Only roll out as far as you can without your hips sagging.'),
  e('russian-twist', 'Russian Twist', 'core', [], 'bodyweight', false, [
    'Sit with knees bent and lean back slightly.',
    'Rotate your torso side to side, touching the floor or holding a weight.',
  ], 'Move from the ribcage, not just the arms.'),
  e('kb-swing', 'Kettlebell Swing', 'glutes', ['hamstrings', 'core', 'back'], 'kettlebell', true, [
    'Stand with the kettlebell slightly in front of you.',
    'Hike it back between your legs with a hip hinge.',
    'Snap the hips forward explosively so the bell floats to chest height.',
    'Let it fall back and hinge again.',
  ], 'Power comes from the hips — the arms are just ropes.'),
];

export const exerciseMap = new Map(EXERCISE_LIBRARY.map((x) => [x.id, x]));
