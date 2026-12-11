'use client'

import {AlertTriangle} from 'lucide-react'

import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Label} from '@/components/ui/label'
import {RadioGroup, RadioGroupItem} from '@/components/ui/radio-group'

/**
 * Champs partagés des formulaires du bureau (s40) : `radio-group` à deux
 * options (§2.1) et résumé d'erreurs ancré (§3.1, §3.9).
 */

export function ChoiceGroup({
  id,
  legend,
  value,
  options,
  error,
  disabled,
  onChange,
}: {
  id: string
  legend: string
  value: string
  options: {value: string; label: string}[]
  error?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const errorId = `${id}-error`
  return (
    <fieldset className="flex flex-col gap-2">
      <legend id={`${id}-legend`} className="text-base font-medium">
        {legend}
      </legend>
      <RadioGroup
        id={id}
        aria-labelledby={`${id}-legend`}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        className="flex flex-col gap-3 sm:flex-row sm:gap-6"
      >
        {options.map((option) => (
          <div key={option.value} className="flex min-h-12 items-center gap-3">
            <RadioGroupItem
              id={`${id}-${option.value}`}
              value={option.value}
              className="size-5"
            />
            <Label
              htmlFor={`${id}-${option.value}`}
              className="text-base font-normal"
            >
              {option.label}
            </Label>
          </div>
        ))}
      </RadioGroup>
      {error && (
        <p id={errorId} className="text-destructive-text text-[15px]">
          {error}
        </p>
      )}
    </fieldset>
  )
}

/** Le résumé d'erreurs, en tête de formulaire, chaque erreur ancrée à son champ. */
export function ErrorSummary({
  title,
  errors,
}: {
  title: string
  errors: {fieldId: string; label: string; message: string}[]
}) {
  if (errors.length === 0) return null
  return (
    <Alert role="alert" variant="destructive" className="border-2">
      <AlertTriangle aria-hidden="true" />
      <AlertTitle className="text-[17px] font-bold">{title}</AlertTitle>
      <AlertDescription className="text-foreground text-[15px]">
        <ul className="flex flex-col gap-1">
          {errors.map((error) => (
            <li key={error.fieldId}>
              <a
                href={`#${error.fieldId}`}
                className="font-semibold underline underline-offset-4"
              >
                {error.label}
              </a>{' '}
              : {error.message}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
