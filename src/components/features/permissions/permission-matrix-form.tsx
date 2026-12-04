'use client'

import {CircleAlert, CircleCheck, Undo2} from 'lucide-react'
import {useTranslations} from 'next-intl'
import {useEffect, useRef, useState} from 'react'
import {Controller, useForm, useWatch} from 'react-hook-form'

import type {PermissionMatrixFormState} from '@/app/[locale]/(bureau)/bureau/droits/actions'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Checkbox} from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type {
  PermissionMatrixGroup,
  PermissionMatrixRow,
} from '@/services/rules/action-permission-rules'
import {
  actionLabelKeyOf,
  MEMBER_SPACE_GROUP,
  OverridableRole,
} from '@/services/types/domain/action-matrix-types'
import {ActionIdConst} from '@/services/types/domain/action-registry-types'
import type {OrganizationRole} from '@/services/types/domain/organization-types'

export type PermissionMatrixSaveAction = (
  prevState: PermissionMatrixFormState | undefined,
  formData: FormData
) => Promise<PermissionMatrixFormState>

type PermissionMatrixFormProps = {
  /** La matrice calculee par le service (`buildPermissionMatrix`). */
  groups: readonly PermissionMatrixGroup[]
  /** Role de la personne connectee : seul le Bureau voit la confirmation G. */
  viewerRole: OrganizationRole | undefined
  saveAction: PermissionMatrixSaveAction
}

/** Valeurs du formulaire, indexees par nom de champ (sans point : RHF). */
type MatrixValues = Record<string, boolean>

type Feedback =
  | {status: 'idle'}
  | {status: 'success'; message: string; details: string[]}
  | {status: 'error'; message: string}

type EditableCell = {
  name: string
  actionId: string
  role: OverridableRole
  defaultValue: boolean
}

const EDITABLE_ROLES: readonly OverridableRole[] = ['member', 'board']

const fieldNameOf = (role: OverridableRole, actionId: string) =>
  `${role}__${actionId.replaceAll('.', '_')}`

/** Cle envoyee a l'action : role et identifiant d'action, en clair. */
const formDataKeyOf = (role: OverridableRole, actionId: string) =>
  `${role}:${actionId}`

const editableCellsOf = (row: PermissionMatrixRow): EditableCell[] =>
  EDITABLE_ROLES.filter((role) => row.cells[role].editable).map((role) => ({
    name: fieldNameOf(role, row.actionId),
    actionId: row.actionId,
    role,
    defaultValue: row.cells[role].defaultValue,
  }))

const initialValuesOf = (
  groups: readonly PermissionMatrixGroup[]
): MatrixValues =>
  Object.fromEntries(
    groups
      .flatMap((group) => group.rows)
      .flatMap((row) =>
        editableCellsOf(row).map((cell) => [
          cell.name,
          row.cells[cell.role].value,
        ])
      )
  )

const valuesToFormData = (
  cells: readonly EditableCell[],
  values: MatrixValues
): FormData => {
  const formData = new FormData()
  for (const cell of cells) {
    formData.set(
      formDataKeyOf(cell.role, cell.actionId),
      String(values[cell.name] === true)
    )
  }
  return formData
}

const isRowModified = (row: PermissionMatrixRow, values: MatrixValues) =>
  editableCellsOf(row).some(
    (cell) => (values[cell.name] ?? false) !== cell.defaultValue
  )

const defaultKeyOf = (row: PermissionMatrixRow): string => {
  const member = row.cells.member.defaultValue
  const board = row.cells.board.defaultValue
  if (member && board) return 'defaults.memberBoardOwner'
  if (member) return 'defaults.memberOwner'
  if (board) return 'defaults.boardOwner'
  return 'defaults.owner'
}

const OWN_RIGHT_FIELD = fieldNameOf(
  'board',
  ActionIdConst.ASSOCIATION_PERMISSIONS_MANAGE
)

/**
 * Ecran « Droits par role » (s37b, planches A a H) : une carte par groupe, un
 * tableau role x action dont chaque cellule reglable est une case a cocher.
 * Rien ne s'applique au clic sur une case : l'enregistrement est l'acte. La
 * matrice vient du service ; l'ecran ne recalcule ni defaut ni verrou.
 */
export function PermissionMatrixForm({
  groups,
  viewerRole,
  saveAction,
}: PermissionMatrixFormProps) {
  const t = useTranslations('BureauPermissionsPage')
  const [initialValues] = useState(() => initialValuesOf(groups))
  const form = useForm<MatrixValues>({defaultValues: initialValues})
  const watched = useWatch({control: form.control})
  const values: MatrixValues = Object.fromEntries(
    Object.keys(initialValues).map((name) => [
      name,
      watched[name] ?? initialValues[name],
    ])
  )
  const [baseline, setBaseline] = useState<MatrixValues>(initialValues)
  const [feedback, setFeedback] = useState<Feedback>({status: 'idle'})
  const [saving, setSaving] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const errorRef = useRef<HTMLDivElement>(null)

  const rows = groups.flatMap((group) => group.rows)
  const cells = rows.flatMap(editableCellsOf)
  const pendingCount = cells.filter(
    (cell) => values[cell.name] !== baseline[cell.name]
  ).length
  const modifiedRows = rows.filter((row) => isRowModified(row, values)).length

  useEffect(() => {
    if (feedback.status === 'error') errorRef.current?.focus()
  }, [feedback])

  const resetCells = (targets: readonly EditableCell[]) => {
    for (const cell of targets) {
      form.setValue(cell.name, cell.defaultValue, {shouldDirty: true})
    }
  }

  const save = async () => {
    const submitted = form.getValues()
    setSaving(true)
    setFeedback({status: 'idle'})
    try {
      const result = await saveAction(
        undefined,
        valuesToFormData(cells, submitted)
      )
      if (result.success) {
        setBaseline(submitted)
        setFeedback({
          status: 'success',
          message: result.message ?? t('success.title'),
          details: result.details ?? [],
        })
      } else {
        setFeedback({
          status: 'error',
          message: result.message ?? t('errors.failed'),
        })
      }
    } catch {
      setFeedback({status: 'error', message: t('errors.failed')})
    } finally {
      setSaving(false)
    }
  }

  const withdrawsOwnRight =
    viewerRole === 'board' &&
    baseline[OWN_RIGHT_FIELD] === true &&
    values[OWN_RIGHT_FIELD] === false

  const onSubmit = form.handleSubmit(async () => {
    if (withdrawsOwnRight) {
      setConfirmOpen(true)
      return
    }
    await save()
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {feedback.status === 'success' && (
        <Alert role="status">
          <CircleCheck className="text-primary" strokeWidth={1.75} />
          <AlertTitle className="text-[17px] font-semibold">
            {feedback.message}
          </AlertTitle>
          {feedback.details.length > 0 && (
            <AlertDescription className="text-foreground text-[17px]">
              {feedback.details.map((detail) => (
                <p key={detail}>{detail}</p>
              ))}
            </AlertDescription>
          )}
        </Alert>
      )}

      {modifiedRows > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-foreground text-base">
            {t('toolbar.modifiedRows', {count: modifiedRows})}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            className="h-14 w-full sm:h-11 sm:w-auto"
            onClick={() => resetCells(cells)}
          >
            <Undo2 aria-hidden="true" className="size-5" strokeWidth={1.75} />
            {t('toolbar.resetAll')}
          </Button>
        </div>
      )}

      {groups.map((group) => (
        <Card
          key={group.group}
          className="gap-4 px-4 py-4 shadow-none sm:px-6 sm:py-6"
        >
          <CardHeader className="px-0">
            <CardTitle>
              <h3 className="text-xl leading-snug font-semibold">
                {t(`groups.${group.group}.title`)}
              </h3>
            </CardTitle>
            {group.group === MEMBER_SPACE_GROUP && (
              <p className="text-muted-foreground text-base">
                {t(`groups.${group.group}.description`)}
              </p>
            )}
          </CardHeader>
          <CardContent className="px-0">
            <Table className="max-sm:block">
              <TableHeader className="max-sm:hidden">
                <TableRow>
                  <TableHead scope="col">{t('columns.action')}</TableHead>
                  <TableHead scope="col">{t('columns.member')}</TableHead>
                  <TableHead scope="col">{t('columns.board')}</TableHead>
                  <TableHead scope="col">{t('columns.owner')}</TableHead>
                  <TableHead scope="col">{t('columns.default')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="max-sm:flex max-sm:flex-col max-sm:gap-3">
                {group.rows.map((row) => (
                  <MatrixRow
                    key={row.actionId}
                    row={row}
                    values={values}
                    disabled={saving}
                    control={form.control}
                    onReset={() => resetCells(editableCellsOf(row))}
                  />
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}

      {feedback.status === 'error' && (
        <Alert
          ref={errorRef}
          tabIndex={-1}
          variant="destructive"
          className="border-destructive border-2"
        >
          <CircleAlert strokeWidth={1.75} />
          <AlertDescription className="text-foreground text-[17px]">
            {feedback.message}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-3">
        <p aria-live="polite" className="text-muted-foreground text-base">
          {t('pending', {count: pendingCount})}
        </p>
        <Button
          type="submit"
          disabled={saving || pendingCount === 0}
          className="h-14 w-full sm:h-12 sm:w-auto sm:min-w-64 sm:self-start"
        >
          {saving ? t('saving') : t('submit')}
        </Button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirm.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('confirm.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('confirm.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save()}>
              {t('confirm.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  )
}

type MatrixRowProps = {
  row: PermissionMatrixRow
  values: MatrixValues
  disabled: boolean
  control: ReturnType<typeof useForm<MatrixValues>>['control']
  onReset: () => void
}

/**
 * Une ligne de la matrice ; sous 640 px, une carte empilee : le libelle en
 * titre, puis les paires role / controle dans l'ordre des colonnes (§3.5).
 */
function MatrixRow({row, values, disabled, control, onReset}: MatrixRowProps) {
  const t = useTranslations('BureauPermissionsPage')
  const action = t(row.labelKey)
  const hintKey = row.labelKey.replace(/\.label$/, '.hint')
  const modified = isRowModified(row, values)

  return (
    <TableRow className="max-sm:flex max-sm:flex-col max-sm:gap-2 max-sm:rounded-md max-sm:border max-sm:p-4">
      <TableHead
        scope="row"
        className="text-foreground h-auto bg-transparent py-3 text-[17px] font-medium whitespace-normal max-sm:px-0"
      >
        <span className="block">{action}</span>
        {t.has(hintKey) && (
          <span className="text-muted-foreground block text-[15px] font-normal">
            {t(hintKey)}
          </span>
        )}
        {row.requires.length > 0 && (
          <span className="text-muted-foreground block text-[15px] font-normal">
            {t('requires', {
              actions: joinLabels(
                row.requires.map((id) => `« ${t(actionLabelKeyOf(id))} »`),
                t('requiresJoin')
              ),
            })}
          </span>
        )}
      </TableHead>
      <MatrixCell label={t('columns.member')}>
        {row.cells.member.editable ? (
          <RoleCheckbox
            name={fieldNameOf('member', row.actionId)}
            label={t('cell.label', {role: t('columns.member'), action})}
            control={control}
            disabled={disabled}
          />
        ) : (
          <span role="img" aria-label={t('cell.notApplicableLabel')}>
            <span className="max-sm:hidden">{t('cell.notApplicable')}</span>
            <span className="sm:hidden">{t('cell.notApplicableShort')}</span>
          </span>
        )}
      </MatrixCell>
      <MatrixCell label={t('columns.board')}>
        <RoleCheckbox
          name={fieldNameOf('board', row.actionId)}
          label={t('cell.label', {role: t('columns.board'), action})}
          control={control}
          disabled={disabled}
        />
      </MatrixCell>
      <MatrixCell label={t('columns.owner')}>
        <span className="flex items-center gap-2">
          <Checkbox
            checked
            disabled
            aria-disabled="true"
            aria-label={t('cell.label', {role: t('columns.owner'), action})}
            className="bg-muted text-muted-foreground data-[state=checked]:bg-muted data-[state=checked]:text-muted-foreground data-[state=checked]:border-input size-5"
          />
          <span className="text-muted-foreground text-[15px]">
            {t('cell.always')}
          </span>
        </span>
      </MatrixCell>
      <TableCell className="h-auto max-sm:px-0">
        {modified && (
          <span className="flex flex-col items-start gap-1">
            <Badge variant="secondary">{t('modified')}</Badge>
            <span className="text-muted-foreground text-[15px]">
              {t(defaultKeyOf(row))}
            </span>
            <Button
              type="button"
              variant="link"
              disabled={disabled}
              className="text-link h-11 px-0 max-sm:h-14 max-sm:w-full max-sm:border max-sm:no-underline"
              onClick={onReset}
            >
              {t('resetRow')}
            </Button>
          </span>
        )}
      </TableCell>
    </TableRow>
  )
}

function MatrixCell({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <TableCell className="max-sm:flex max-sm:min-h-11 max-sm:items-center max-sm:justify-between max-sm:px-0 max-sm:py-0">
      <span aria-hidden="true" className="text-[15px] font-medium sm:hidden">
        {label}
      </span>
      {children}
    </TableCell>
  )
}

function RoleCheckbox({
  name,
  label,
  control,
  disabled,
}: {
  name: string
  label: string
  control: MatrixRowProps['control']
  disabled: boolean
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({field}) => (
        <span className="inline-flex size-11 items-center justify-center">
          <Checkbox
            checked={field.value === true}
            disabled={disabled}
            aria-label={label}
            className="size-5"
            onCheckedChange={(checked) => field.onChange(checked === true)}
          />
        </span>
      )}
    />
  )
}

/** « A », « A » et « B », « A », « B » et « C ». */
const joinLabels = (labels: readonly string[], lastSeparator: string) =>
  labels.length <= 1
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')}${lastSeparator}${labels.at(-1)}`
