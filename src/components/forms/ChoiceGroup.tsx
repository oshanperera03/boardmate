interface ChoiceGroupProps<T extends string> {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
}

export function ChoiceGroup<T extends string>({ label, value, options, onChange }: ChoiceGroupProps<T>) {
  return (
    <div className="grid gap-2">
      <label className="text-sm font-semibold text-slate-700">{label}</label>
      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium ${value === option.value ? 'border-[#ead1bf] bg-[#fff0e6] text-[#a95636]' : 'border-[#e8e1d8] text-slate-700'}`}>
            <input type="radio" name={label} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="size-4 accent-[#c85d3b]" />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  )
}
