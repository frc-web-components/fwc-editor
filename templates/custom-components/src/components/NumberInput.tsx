/**
 * A number box that only calls onChange when you press Enter or click away, so the robot
 * doesn't get "1" and "12" while you type "120".
 */
export function NumberInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <input
      // A new key makes a new box, so it shows the robot's value whenever that changes.
      key={value}
      type="number"
      step="any"
      aria-label={label}
      defaultValue={value}
      onBlur={(e) => {
        const typed = e.target.valueAsNumber;
        if (!Number.isNaN(typed) && typed !== value) onChange(typed);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      style={{ width: 90, padding: 4 }}
    />
  );
}
