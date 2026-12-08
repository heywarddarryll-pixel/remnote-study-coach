import { declareIndexPlugin, type ReactRNPlugin, WidgetLocation } from '@remnote/plugin-sdk';
import { SUBJECT_OPTIONS } from '../lib/prompt';
import '../style.css';
import '../index.css';

async function onActivate(plugin: ReactRNPlugin) {
  await plugin.settings.registerStringSetting({
    id: 'api-key',
    title: 'Anthropic API key',
    description:
      'Your own key from console.anthropic.com (starts with sk-ant-). It is stored in your RemNote settings and only sent to api.anthropic.com.',
    defaultValue: '',
  });

  await plugin.settings.registerDropdownSetting({
    id: 'model',
    title: 'Claude model',
    description: 'Sonnet is the best balance of question quality and cost. Haiku is cheapest; Opus is strongest.',
    defaultValue: 'claude-sonnet-5-5',
    options: [
      { key: 'sonnet', label: 'Claude Sonnet 5.5', value: 'claude-sonnet-5-5' },
      { key: 'haiku', label: 'Claude Haiku 5.5', value: 'claude-haiku-5-5' },
      { key: 'opus', label: 'Claude Opus 5.5', value: 'claude-opus-5-5' },
    ],
  });

  await plugin.settings.registerDropdownSetting({
    id: 'subject',
    title: 'Default subject mode',
    description: 'Changes the kinds of questions asked. You can also switch it in the sidebar.',
    defaultValue: 'auto',
    options: SUBJECT_OPTIONS,
  });

  await plugin.app.registerWidget('study_coach', WidgetLocation.RightSidebar, {
    dimensions: { height: 'auto', width: '100%' },
    widgetTabTitle: 'Study Coach',
    widgetTabIcon: 'https://cdn.jsdelivr.net/npm/@tabler/icons@2.47.0/icons/school.svg',
  });

  await plugin.app.registerCommand({
    id: 'open-study-coach',
    name: 'Study Coach: open sidebar',
    action: async () => {
      await plugin.window.openWidgetInRightSidebar('study_coach');
    },
  });
}

async function onDeactivate(_: ReactRNPlugin) {}

declareIndexPlugin(onActivate, onDeactivate);
