import type { A2uiComponent, A2uiMessage, WorkspaceState } from '@tessera/protocol';
import {
  TESSERA_CATALOG_ID,
  createSurface,
  updateComponents,
  updateDataModel,
} from '@tessera/protocol';
import { DEMO_ROLE, roleSurfaceData } from './data';

export const EXPLORE_SURFACE_ID = 'explore-main';

function text(id: string, value: unknown, variant?: string): A2uiComponent {
  return {
    id,
    component: 'Text',
    text: value,
    ...(variant ? { variant } : {}),
  };
}

function exploreComponents(): A2uiComponent[] {
  return [
    {
      id: 'root',
      component: 'Column',
      children: [
        'banner',
        'profile-card',
        'responsibilities-card',
        'skills-card',
        'preferences-card',
        'actions-row',
        'status-text',
        'evidence-row',
      ],
    },

    { id: 'banner', component: 'Card', child: 'banner-col' },
    {
      id: 'banner-col',
      component: 'Column',
      children: ['banner-title', 'banner-body'],
    },
    text('banner-title', 'Phase 0 · A2UI 链路验证', 'h4'),
    text(
      'banner-body',
      'Mock Agent 输出官方 A2UI v0.9 消息。以下职业内容是占位 fixture，不是已核实数据；此页面只用于验证渲染、绑定与回传。',
      'caption',
    ),

    { id: 'profile-card', component: 'Card', child: 'profile-col' },
    {
      id: 'profile-col',
      component: 'Column',
      children: ['role-title', 'role-summary', 'role-aliases'],
    },
    text('role-title', { path: '/role/displayName' }, 'h2'),
    text('role-summary', { path: '/role/summary' }, 'body'),
    text('role-aliases', { path: '/role/aliases' }, 'caption'),

    { id: 'responsibilities-card', component: 'Card', child: 'responsibilities-col' },
    {
      id: 'responsibilities-col',
      component: 'Column',
      children: ['responsibilities-title', 'responsibilities-text'],
    },
    text('responsibilities-title', '职责（示例）', 'h3'),
    text('responsibilities-text', { path: '/role/responsibilitiesText' }, 'body'),

    { id: 'skills-card', component: 'Card', child: 'skills-col' },
    {
      id: 'skills-col',
      component: 'Column',
      children: ['skills-title', 'skills-text'],
    },
    text('skills-title', '技能（示例）', 'h3'),
    text('skills-text', { path: '/role/skillsText' }, 'body'),

    { id: 'preferences-card', component: 'Card', child: 'preferences-col' },
    {
      id: 'preferences-col',
      component: 'Column',
      children: ['preferences-title', 'preferences-row', 'preferences-hint'],
    },
    text('preferences-title', '工作空间偏好', 'h3'),
    {
      id: 'preferences-row',
      component: 'Row',
      children: ['pref-region-field', 'pref-mirror-col'],
      align: 'center',
    },
    {
      id: 'pref-region-field',
      component: 'TextField',
      label: '关注地区',
      value: { path: '/preferences/region' },
      variant: 'shortText',
    },
    {
      id: 'pref-mirror-col',
      component: 'Column',
      children: ['pref-mirror-label', 'pref-mirror-value'],
      justify: 'start',
    },
    text('pref-mirror-label', 'A2UI data model 当前值', 'caption'),
    text('pref-mirror-value', { path: '/preferences/region' }, 'body'),
    text(
      'preferences-hint',
      '输入会先写入 surface data model，再由同步层写入 Workspace State；即使不点击按钮也会保留。',
      'caption',
    ),

    {
      id: 'actions-row',
      component: 'Row',
      children: ['compare-button', 'save-button'],
      justify: 'start',
    },
    {
      id: 'compare-button',
      component: 'Button',
      variant: 'primary',
      child: 'compare-button-label',
      action: {
        event: {
          name: 'add_to_compare',
          context: {
            roleId: { path: '/role/id' },
            roleName: { path: '/role/displayName' },
          },
        },
      },
    },
    text('compare-button-label', '加入比较'),
    {
      id: 'save-button',
      component: 'Button',
      variant: 'default',
      child: 'save-button-label',
      action: {
        event: {
          name: 'select_role',
          context: {
            roleId: { path: '/role/id' },
          },
        },
      },
    },
    text('save-button-label', '收藏职业'),

    text('status-text', { path: '/ui/status' }, 'caption'),

    {
      id: 'evidence-row',
      component: 'Row',
      children: ['evidence-chip'],
      justify: 'start',
      align: 'center',
    },
    {
      id: 'evidence-chip',
      component: 'EvidenceChip',
      label: { path: '/role/sourceLabel' },
      sourceId: { path: '/role/sourceId' },
      status: 'unverified',
    },
  ];
}

export function buildInitialMessages(
  workspace: WorkspaceState,
  surfaceId: string = EXPLORE_SURFACE_ID,
): A2uiMessage[] {
  return [
    createSurface(surfaceId, TESSERA_CATALOG_ID, {
      sendDataModel: true,
      theme: { primaryColor: '#0D5C4D' },
    }),
    updateComponents(surfaceId, exploreComponents()),
    updateDataModel(surfaceId, '/', {
      ...roleSurfaceData(DEMO_ROLE),
      preferences: workspace.preferences,
      ui: {
        status:
          workspace.comparisonRoleIds.length > 0
            ? `工作空间已恢复：比较集合现有 ${workspace.comparisonRoleIds.length} 个职业。`
            : '准备就绪：修改「关注地区」，或点击「加入比较」验证 action 回传。',
        compareCount: workspace.comparisonRoleIds.length,
      },
      workspace: {
        selectedRoleIds: workspace.selectedRoleIds,
        comparisonRoleIds: workspace.comparisonRoleIds,
      },
    }),
  ];
}

export function buildActionMessages(
  workspace: WorkspaceState,
  surfaceId: string,
  status: string,
): A2uiMessage[] {
  return [
    updateDataModel(surfaceId, '/ui/status', status),
    updateDataModel(surfaceId, '/ui/compareCount', workspace.comparisonRoleIds.length),
    updateDataModel(surfaceId, '/workspace/comparisonRoleIds', workspace.comparisonRoleIds),
  ];
}
