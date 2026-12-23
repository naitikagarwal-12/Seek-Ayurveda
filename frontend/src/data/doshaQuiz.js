/**
 * Classical 10-question Prakriti (Dosha constitution) assessment instrument.
 * Used as the interactive questionnaire UI; deterministic scoring runs on the backend
 * via POST /api/v1/auth/dosha-quiz.
 */
export const DOSHA_QUIZ_QUESTIONS = [
  {
    id: 'body_frame',
    domain: 'Sharira (Build)',
    question: 'Which description best matches your natural physical frame since early adulthood?',
    subtitle: 'Consider your baseline bone structure rather than temporary weight changes.',
    options: [
      { value: 'vata', label: 'Slim, narrow, light-boned; hard to gain weight', note: 'Vata • Laghu / Sukshma' },
      { value: 'pitta', label: 'Medium, proportional, athletic muscular build', note: 'Pitta • Madhyama' },
      { value: 'kapha', label: 'Broad, sturdy, heavier frame; gains weight easily', note: 'Kapha • Guru / Sthira' },
    ],
  },
  {
    id: 'skin',
    domain: 'Twak (Skin)',
    question: 'How does your skin generally behave across most seasons?',
    subtitle: 'Observe oiliness, sensitivity, and natural hydration without heavy products.',
    options: [
      { value: 'vata', label: 'Dry, thin, rough, cool to touch; prone to flaking', note: 'Vata • Ruksha / Sheeta' },
      { value: 'pitta', label: 'Warm, sensitive, prone to redness, freckles, or breakouts', note: 'Pitta • Ushna / Tikshna' },
      { value: 'kapha', label: 'Smooth, thick, softly hydrated or slightly oily', note: 'Kapha • Snigdha / Shlakshna' },
    ],
  },
  {
    id: 'hair',
    domain: 'Kesha (Hair)',
    question: 'What best describes the natural texture of your hair?',
    subtitle: 'Think of your unstyled baseline hair condition.',
    options: [
      { value: 'vata', label: 'Dry, coarse, frizzy, brittle, or wavy', note: 'Vata • Dry / Variable' },
      { value: 'pitta', label: 'Fine, straight, prone to early graying or thinning', note: 'Pitta • Warm / Fine' },
      { value: 'kapha', label: 'Thick, dense, lustrous, and strong', note: 'Kapha • Heavy / Lustrous' },
    ],
  },
  {
    id: 'digestion',
    domain: 'Agni (Digestion)',
    question: 'How does your digestion typically respond to meals?',
    subtitle: 'Select the pattern that best describes your baseline over the past year.',
    options: [
      { value: 'vata', label: 'Irregular appetite, bloating, or gas', note: 'Vata • Vishama Agni' },
      { value: 'pitta', label: 'Sharp hunger, quick digestion, occasional acidity', note: 'Pitta • Tikshna Agni' },
      { value: 'kapha', label: 'Slow, steady digestion with heaviness after meals', note: 'Kapha • Manda Agni' },
    ],
  },
  {
    id: 'appetite',
    domain: 'Kshudha (Appetite)',
    question: 'What happens if you miss or delay a regular meal by 2 hours?',
    subtitle: 'Focus on your most consistent physical reaction.',
    options: [
      { value: 'vata', label: 'I often forget to eat; appetite comes and goes', note: 'Vata • Variable' },
      { value: 'pitta', label: 'I become sharply hungry, warm, or irritable', note: 'Pitta • Intense' },
      { value: 'kapha', label: 'I can skip meals calmly with steady energy', note: 'Kapha • Steady' },
    ],
  },
  {
    id: 'climate',
    domain: 'Ritu (Climate)',
    question: 'Which weather or climate feels most uncomfortable for you?',
    subtitle: 'Note which environmental shift drains your comfort fastest.',
    options: [
      { value: 'vata', label: 'Cold, dry, and windy weather', note: 'Vata • Cold sensitivity' },
      { value: 'pitta', label: 'Intense heat, direct sun, and humidity', note: 'Pitta • Heat sensitivity' },
      { value: 'kapha', label: 'Cold, damp, foggy, and overcast weather', note: 'Kapha • Damp sensitivity' },
    ],
  },
  {
    id: 'sleep',
    domain: 'Nidra (Sleep)',
    question: 'How would you characterize your natural sleep quality?',
    subtitle: 'Consider typical nights free from major external disruption.',
    options: [
      { value: 'vata', label: 'Light, interrupted, easily woken; active dreams', note: 'Vata • Light sleep' },
      { value: 'pitta', label: 'Moderate duration (6–7 hrs), wakes alert or warm', note: 'Pitta • Sound / Moderate' },
      { value: 'kapha', label: 'Deep, heavy, prolonged; slow to wake up', note: 'Kapha • Deep sleep' },
    ],
  },
  {
    id: 'energy',
    domain: 'Bala (Energy)',
    question: 'How does your stamina unfold during a busy week?',
    subtitle: 'Observe your energy pacing from morning to evening.',
    options: [
      { value: 'vata', label: 'Quick bursts of energy followed by sudden fatigue', note: 'Vata • Fluctuating' },
      { value: 'pitta', label: 'Focused, driven intensity; can push until burnout', note: 'Pitta • Sharp' },
      { value: 'kapha', label: 'Slow start, steady endurance all day long', note: 'Kapha • Sustained' },
    ],
  },
  {
    id: 'mind_memory',
    domain: 'Buddhi (Memory)',
    question: 'How do you learn and retain new information?',
    subtitle: 'Compare speed of grasping versus long-term recall.',
    options: [
      { value: 'vata', label: 'Learn quickly, forget quickly; many ideas at once', note: 'Vata • Agile' },
      { value: 'pitta', label: 'Sharp, analytical focus; strong precision recall', note: 'Pitta • Penetrating' },
      { value: 'kapha', label: 'Learn steadily and retain details for a long time', note: 'Kapha • Durable' },
    ],
  },
  {
    id: 'stress',
    domain: 'Manas (Stress)',
    question: 'Under unexpected pressure, what is your default emotional response?',
    subtitle: 'Choose the first reaction that tends to arise naturally.',
    options: [
      { value: 'vata', label: 'Worry, restlessness, or overthinking', note: 'Vata • Anxiety tendency' },
      { value: 'pitta', label: 'Frustration, impatience, or sharp critique', note: 'Pitta • Intensity tendency' },
      { value: 'kapha', label: 'Withdrawal, sluggishness, or holding on quietly', note: 'Kapha • Inertia tendency' },
    ],
  },
];
