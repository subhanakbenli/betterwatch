import { useLocalSearchParams } from 'expo-router';

import { isLocalDay, todayLocalDay } from '../../src/domain/dates';
import { DayView } from '../../src/ui/DayView';

export default function DayScreen() {
  const { day } = useLocalSearchParams<{ day: string }>();
  return <DayView initialDay={day && isLocalDay(day) ? day : todayLocalDay()} />;
}
