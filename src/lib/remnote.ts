import { type RNPlugin, type PluginRem, SetRemType } from '@remnote/plugin-sdk';

const MAX_NODES = 400;
const MAX_CHARS = 30000;

/** The Rem to study: the document open in the focused pane, else the focused Rem. */
export async function getStudyRem(plugin: RNPlugin): Promise<PluginRem | undefined> {
  const paneId = await plugin.window.getFocusedPaneId();
  const id = await plugin.window.getOpenPaneRemId(paneId);
  if (id) {
    const rem = await plugin.rem.findOne(id);
    if (rem) return rem;
  }
  return plugin.focus.getFocusedRem();
}

export async function remTitle(plugin: RNPlugin, rem: PluginRem): Promise<string> {
  return ((await plugin.richText.toString(rem.text || [])) || 'Untitled').trim();
}

/** Rem and its descendants as an indented outline. */
export async function remToOutline(plugin: RNPlugin, root: PluginRem): Promise<{ text: string; count: number }> {
  const lines: string[] = [];
  let count = 0;
  let chars = 0;

  async function walk(rem: PluginRem, depth: number) {
    if (count >= MAX_NODES || chars >= MAX_CHARS) return;
    const front = (await plugin.richText.toString(rem.text || [])).trim();
    const back = rem.backText ? (await plugin.richText.toString(rem.backText)).trim() : '';
    if (front || back) {
      const line = '  '.repeat(depth) + '- ' + front + (back ? ' → ' + back : '');
      lines.push(line);
      chars += line.length;
      count++;
    }
    for (const child of await rem.getChildrenRem()) {
      await walk(child, depth + 1);
      if (count >= MAX_NODES || chars >= MAX_CHARS) break;
    }
  }

  await walk(root, 0);
  if (count >= MAX_NODES || chars >= MAX_CHARS) lines.push('… (notes truncated)');
  return { text: lines.join('\n'), count };
}

export type ParsedCard =
  | { kind: 'basic'; front: string; back: string }
  | { kind: 'concept'; front: string; back: string }
  | { kind: 'cloze'; text: string };

/** Pull flashcards out of the ```remnote block in the wrap-up message. */
export function parseCards(message: string): ParsedCard[] {
  const block = message.match(/```remnote\s*\n([\s\S]*?)```/i) || message.match(/```[a-z]*\s*\n([\s\S]*?)```/i);
  if (!block) return [];
  const cards: ParsedCard[] = [];
  for (let raw of block[1].split('\n')) {
    const line = raw.replace(/^\s*[-*]\s+/, '').trim();
    if (!line) continue;
    if (line.includes('>>')) {
      const [front, ...rest] = line.split('>>');
      const back = rest.join('>>').trim();
      if (front.trim() && back) cards.push({ kind: 'basic', front: front.trim(), back });
    } else if (line.includes('::')) {
      const [front, ...rest] = line.split('::');
      const back = rest.join('::').trim();
      if (front.trim() && back) cards.push({ kind: 'concept', front: front.trim(), back });
    } else if (/\{\{.+?\}\}/.test(line)) {
      cards.push({ kind: 'cloze', text: line });
    }
  }
  return cards;
}

/** Create the cards under a new "Study Coach review" Rem inside the studied document. */
export async function addCardsToRemNote(plugin: RNPlugin, parent: PluginRem, cards: ParsedCard[]): Promise<number> {
  const header = await plugin.rem.createRem();
  if (!header) throw new Error('RemNote did not allow creating a Rem.');
  const date = new Date().toLocaleDateString();
  await header.setText([`Study Coach review – ${date}`]);
  await header.setParent(parent);

  let made = 0;
  for (const card of cards) {
    const rem = await plugin.rem.createRem();
    if (!rem) continue;
    if (card.kind === 'cloze') {
      // Strip the braces, then apply cloze formatting to each hidden range.
      let plain = '';
      const ranges: [number, number][] = [];
      const re = /\{\{(.+?)\}\}/g;
      let last = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(card.text))) {
        plain += card.text.slice(last, m.index);
        const start = plain.length;
        plain += m[1];
        ranges.push([start, plain.length]);
        last = m.index + m[0].length;
      }
      plain += card.text.slice(last);
      let rich = await plugin.richText.text(plain).value();
      for (const [s, e] of ranges) {
        rich = await plugin.richText.applyTextFormatToRange(rich, s, e, 'cloze');
      }
      await rem.setText(rich);
    } else {
      await rem.setText(await plugin.richText.text(card.front).value());
      await rem.setBackText(await plugin.richText.text(card.back).value());
      if (card.kind === 'concept') {
        await rem.setType(SetRemType.CONCEPT);
        await rem.setPracticeDirection('both');
      } else {
        await rem.setPracticeDirection('forward');
      }
    }
    await rem.setParent(header);
    made++;
  }
  return made;
}
