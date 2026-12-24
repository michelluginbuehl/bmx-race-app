import { expect, it } from 'vitest';
import { answerDialog, askChoice, askConfirm, askFields, getCurrentDialog, isDialogOpen, showMessage } from '../src/utils/dialogs';

const answer = (value: string | null, fields = {}) => answerDialog(getCurrentDialog()!.id, value === null ? null : { value, fields });

it('beantwortet Bestätigungen mit ja oder nein', async () => {
  const yes = askConfirm({ title: 'Laden?', confirmLabel: 'Online-Stand laden', cancelLabel: 'Lokal behalten' });
  expect(getCurrentDialog()).toMatchObject({ options: [{ label: 'Online-Stand laden' }], cancelLabel: 'Lokal behalten' });
  answer('confirm');
  expect(await yes).toBe(true);

  const no = askConfirm({ title: 'Laden?', confirmLabel: 'Laden' });
  answer(null);
  expect(await no).toBe(false);
});

it('liefert Auswahl und Eingaben, beim Abbrechen null', async () => {
  const choice = askChoice({ title: 'Wer?', options: [{ value: 'all', label: 'Alle' }, { value: 'enough', label: 'Nur genügend' }] });
  answer('enough');
  expect(await choice).toBe('enough');

  const input = askFields({ title: 'Name', fields: [{ name: 'name', label: 'Name', value: '' }], confirmLabel: 'Speichern' });
  answer('confirm', { name: 'Cup' });
  expect(await input).toEqual({ name: 'Cup' });

  const cancelled = askFields({ title: 'Name', fields: [], confirmLabel: 'Speichern' });
  answer(null);
  expect(await cancelled).toBeNull();
});

it('zeigt Dialoge nacheinander und ein Doppeltipp beantwortet nur den ersten', async () => {
  const first = showMessage('Eins');
  const second = askConfirm({ title: 'Zwei', confirmLabel: 'Löschen', danger: true });
  const firstId = getCurrentDialog()!.id;
  answerDialog(firstId, { value: 'ok', fields: {} });
  answerDialog(firstId, { value: 'ok', fields: {} });
  await first;
  expect(getCurrentDialog()?.title).toBe('Zwei');
  answer(null);
  expect(await second).toBe(false);
  expect(isDialogOpen()).toBe(false);
});
