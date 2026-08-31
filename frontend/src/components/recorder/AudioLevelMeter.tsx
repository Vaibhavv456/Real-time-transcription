interface AudioLevelMeterProps {
  level: number; // 0..1
}

export default function AudioLevelMeter({ level }: AudioLevelMeterProps) {
  const clamped = Math.max(0, Math.min(1, level));
  const barCount = 20;
  const activeBars = Math.round(clamped * barCount);

  return (
    <div className="flex items-center gap-1" aria-label="Microphone level">
      {Array.from({ length: barCount }).map((_, i) => (
        <span
          key={i}
          className={`h-4 w-1.5 rounded-sm transition-colors duration-75 ${
            i < activeBars ? 'bg-green-500' : 'bg-slate-200'
          }`}
        />
      ))}
    </div>
  );
}