import { ExerciseType } from 'react-native-health-connect';

/** Sık kullanılan Health Connect antrenman türleri; listede olmayan "Antrenman" diye gösterilir. */
const EXERCISE_LABELS: Readonly<Record<number, string>> = {
  [ExerciseType.WALKING]: 'Yürüyüş',
  [ExerciseType.RUNNING]: 'Koşu',
  [ExerciseType.RUNNING_TREADMILL]: 'Koşu bandı',
  [ExerciseType.HIKING]: 'Doğa yürüyüşü',
  [ExerciseType.BIKING]: 'Bisiklet',
  [ExerciseType.BIKING_STATIONARY]: 'Kondisyon bisikleti',
  [ExerciseType.SWIMMING_POOL]: 'Havuzda yüzme',
  [ExerciseType.SWIMMING_OPEN_WATER]: 'Açık suda yüzme',
  [ExerciseType.ELLIPTICAL]: 'Eliptik',
  [ExerciseType.ROWING_MACHINE]: 'Kürek makinesi',
  [ExerciseType.STAIR_CLIMBING]: 'Merdiven',
  [ExerciseType.STRENGTH_TRAINING]: 'Kuvvet antrenmanı',
  [ExerciseType.HIGH_INTENSITY_INTERVAL_TRAINING]: 'HIIT',
  [ExerciseType.YOGA]: 'Yoga',
  [ExerciseType.PILATES]: 'Pilates',
  [ExerciseType.DANCING]: 'Dans',
  [ExerciseType.SOCCER]: 'Futbol',
  [ExerciseType.BASKETBALL]: 'Basketbol',
  [ExerciseType.TENNIS]: 'Tenis',
  [ExerciseType.BADMINTON]: 'Badminton',
};

export function exerciseLabel(exerciseType: number): string {
  return EXERCISE_LABELS[exerciseType] ?? 'Antrenman';
}
