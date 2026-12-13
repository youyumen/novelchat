<script setup lang="ts">
/**
 * 自己画的 SVG 线条图标，按 name 选。默认 viewBox 24；标签栏的是 28，输入栏的是 30。
 * 线条图标用 currentColor 描边，颜色由外面的 color 决定。
 */
import { computed } from 'vue'
type Mode = 'stroke' | 'fill'
interface Def {
  vb: number
  mode: Mode
  sw?: number
  body: string
}

const GREEN = 'style="fill:var(--wx-green)"'
const BAR = 'style="fill:var(--wx-bar-bg)"'

const ICONS: Record<string, Def> = {
  // 标题栏、通用
  search: { vb: 24, mode: 'stroke', sw: 1.6, body: '<circle cx="10.5" cy="10.5" r="7"/><path d="M15.8 15.8L21 21"/>' },
  'plus-circle': { vb: 24, mode: 'stroke', sw: 1.4, body: '<circle cx="12" cy="12" r="10"/><path d="M12 7.5v9M7.5 12h9"/>' },
  back: { vb: 24, mode: 'stroke', sw: 1.6, body: '<path d="M15 4l-8 8 8 8"/>' },
  more: { vb: 24, mode: 'fill', body: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>' },
  'chevron-right': { vb: 24, mode: 'stroke', sw: 1.8, body: '<path d="M9 5l7 7-7 7"/>' },
  'down-double': { vb: 24, mode: 'stroke', sw: 2, body: '<path d="M6 6l6 6 6-6M6 12l6 6 6-6"/>' },
  close: { vb: 24, mode: 'stroke', sw: 1.6, body: '<path d="M5 5l14 14M19 5L5 19"/>' },
  check: { vb: 24, mode: 'stroke', sw: 2, body: '<path d="M4.5 12.5l5 5 10-11"/>' },
  alert: { vb: 24, mode: 'stroke', sw: 2, body: '<path d="M12 4.5v9"/><circle cx="12" cy="18.5" r=".6"/>' },
  spinner: {
    vb: 24,
    mode: 'stroke',
    sw: 2,
    body: '<path d="M12 3a9 9 0 1 0 9 9" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite"/></path>',
  },
  qrcode: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M14 14h2.5v2.5H14zM18 18h2.5M18 14v1M14 19v1.5"/>',
  },
  // 输入栏（viewBox 30）
  voice: {
    vb: 30,
    mode: 'stroke',
    sw: 1.6,
    body: '<circle cx="15" cy="15" r="12"/><path d="M11 12.5a3.5 3.5 0 010 5M14 10a7 7 0 010 10M17 7.5a10.5 10.5 0 010 15" transform="translate(-1 0)"/>',
  },
  emoji: {
    vb: 30,
    mode: 'stroke',
    sw: 1.6,
    body: '<circle cx="15" cy="15" r="12"/><circle cx="11" cy="12.5" r="1" fill="currentColor"/><circle cx="19" cy="12.5" r="1" fill="currentColor"/><path d="M10 17.5c1.2 2 2.9 3 5 3s3.8-1 5-3"/>',
  },
  // 标签栏（viewBox 28）
  'tab-chats': {
    vb: 28,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M14 4.5c-6 0-10.5 3.9-10.5 8.8 0 2.8 1.5 5.2 3.8 6.8l-.9 3.2 3.7-1.9c1.2.4 2.5.6 3.9.6 6 0 10.5-3.9 10.5-8.7S20 4.5 14 4.5z"/>',
  },
  'tab-chats-on': {
    vb: 28,
    mode: 'fill',
    body: `<path ${GREEN} d="M14 4.5c-6 0-10.5 3.9-10.5 8.8 0 2.8 1.5 5.2 3.8 6.8l-.9 3.2 3.7-1.9c1.2.4 2.5.6 3.9.6 6 0 10.5-3.9 10.5-8.7S20 4.5 14 4.5z"/>`,
  },
  'tab-contacts': {
    vb: 28,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="11" cy="10" r="4.5"/><path d="M3.5 23c.6-4.2 3.8-7 7.5-7s6.9 2.8 7.5 7"/><path d="M19.5 9.5h5M20.5 14h4M21.5 18.5h3"/>',
  },
  'tab-contacts-on': {
    vb: 28,
    mode: 'fill',
    body: `<g ${GREEN}><circle cx="11" cy="10" r="4.5"/><path d="M3 24c.6-4.8 3.9-8 8-8s7.4 3.2 8 8z"/></g><path d="M19.5 9.5h5M20.5 14h4M21.5 18.5h3" fill="none" stroke-width="1.5" style="stroke:var(--wx-green)"/>`,
  },
  'tab-discover': {
    vb: 28,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="14" cy="14" r="10"/><path d="M17.8 10.2l-2.2 5.4-5.4 2.2 2.2-5.4z"/>',
  },
  'tab-discover-on': {
    vb: 28,
    mode: 'fill',
    body: `<circle ${GREEN} cx="14" cy="14" r="10.5"/><path ${BAR} d="M18.4 9.6l-2.5 6.3-6.3 2.5 2.5-6.3z"/>`,
  },
  'tab-me': {
    vb: 28,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="14" cy="9.5" r="5"/><path d="M5 24c.8-4.8 4.5-8 9-8s8.2 3.2 9 8z"/>',
  },
  'tab-me-on': {
    vb: 28,
    mode: 'fill',
    body: `<g ${GREEN}><circle cx="14" cy="9.5" r="5.5"/><path d="M4.5 24.5c.8-5 4.6-8.5 9.5-8.5s8.700 3.500 9.500 8.500z"/></g>`,
  },
  // ⊕ 菜单
  'group-chat': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M10 4C5.8 4 2.5 6.800 2.500 10.300c0 2 1.100 3.700 2.800 4.800l-.6 2.300 2.700-1.400c.8.300 1.700.4 2.600.4 4.200 0 7.500-2.800 7.500-6.100S14.200 4 10 4z"/><path d="M16.500 9.500c2.800.4 5 2.300 5 4.800 0 1.500-.8 2.800-2.100 3.700l.5 1.800-2.200-1.100c-.6.200-1.300.3-2 .3"/>',
  },
  'add-friend': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="9.500" cy="8.500" r="4"/><path d="M2.500 20.500c.5-3.800 3.300-6.200 7-6.200 1.400 0 2.600.3 3.600.9"/><path d="M18 13.500v7M14.500 17h7"/>',
  },
  scan: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M4 8.500V5a1 1 0 011-1h3.500M15.500 4H19a1 1 0 011 1v3.500M20 15.500V19a1 1 0 01-1 1h-3.500M8.500 20H5a1 1 0 01-1-1v-3.500M3.500 12h17"/>',
  },
  pay: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="9"/><path d="M8.500 8.500L12 12.500l3.500-4M8.500 12.500h7M8.500 15.500h7M12 12.500v6"/>',
  },
  // 通讯录
  'new-friend': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.6-4 3.700-6.500 7.500-6.500s6.900 2.500 7.500 6.500z"/>',
  },
  'chat-only': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M12 4.500c-4.700 0-8.500 3.100-8.500 7 0 2.200 1.200 4.200 3.200 5.500l-.7 2.500 3-1.600c.9.200 1.900.4 3 .4 4.700 0 8.500-3.100 8.500-6.900S16.700 4.500 12 4.500z"/>',
  },
  tag: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M3.500 12.500V4.500a1 1 0 011-1h8l7.500 7.500a1 1 0 010 1.400l-7.100 7.100a1 1 0 01-1.400 0z"/><circle cx="8" cy="8" r="1.300"/>',
  },
  official: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3"/>',
  },
  // 发现
  moments: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.200"/><path d="M12 3v5.500M21 12h-5.500M12 21v-5.500M3 12h5.500"/>',
  },
  channels: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="9"/><path d="M10 8.500v7l5.500-3.500z"/>',
  },
  listen: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M4.500 15v-3a7.500 7.500 0 0115 0v3"/><rect x="3.500" y="14" width="4" height="6" rx="1.500"/><rect x="16.500" y="14" width="4" height="6" rx="1.500"/>',
  },
  look: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  },
  nearby: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M12 21.500s6.500-6 6.500-11.500a6.500 6.500 0 00-13 0c0 5.500 6.500 11.500 6.500 11.500z"/><circle cx="12" cy="10" r="2.300"/>',
  },
  shop: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M3 5h2.500l2 10.500h10L20 8H6.500"/><circle cx="9" cy="19.500" r="1.200"/><circle cx="17" cy="19.500" r="1.200"/>',
  },
  miniapp: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="8" cy="8" r="4.500"/><circle cx="16.500" cy="16.500" r="4.500"/><path d="M12 12l1.500 1.500"/>',
  },
  // 我
  service: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="3.500" y="5.500" width="17" height="13" rx="2.500"/><path d="M3.500 10h17M7.500 14.500h3"/>',
  },
  favorites: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/>',
  },
  album: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><circle cx="9" cy="10" r="1.700"/><path d="M4 17l5-4.500 3.500 3 3-2.500 4.500 4"/>',
  },
  card: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="3" y="5.500" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  },
  sticker: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10.500" r=".8" fill="currentColor"/><circle cx="15" cy="10.500" r=".8" fill="currentColor"/><path d="M8.500 14.500c.8 1.500 2 2.200 3.500 2.200s2.700-.7 3.500-2.200"/>',
  },
  settings: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="3"/><path d="M12 3l1.800 2.200 2.800-.6 1 2.700 2.700 1-.6 2.800L21 12l-2.200 1.800.6 2.800-2.700 1-1 2.700-2.800-.6L12 21l-1.800-2.200-2.800.6-1-2.700-2.700-1 .6-2.800L3 12l2.200-1.800-.6-2.800 2.700-1 1-2.700 2.800.6z"/>',
  },
  // 关于工作台：和桌面图标一样（蓝灰圆角方块，四个白色小方块，右下那个淡一点）。
  // 颜色和图案照 android 的 ic_launcher_background.xml、ic_launcher_foreground.xml，按可见的 72dp 缩到 48
  'app-logo': {
    vb: 48,
    mode: 'fill',
    body:
      '<rect width="48" height="48" rx="11" style="fill:#4a6fa5"/>' +
      '<g style="fill:#fff"><rect x="12" y="12" width="10" height="10" rx="2"/><rect x="26" y="12" width="10" height="10" rx="2"/>' +
      '<rect x="12" y="26" width="10" height="10" rx="2"/><rect x="26" y="26" width="10" height="10" rx="2" fill-opacity=".6"/></g>',
  },
  // 聊天信息、文件
  plus: { vb: 24, mode: 'stroke', sw: 1.3, body: '<path d="M12 5v14M5 12h14"/>' },
  minus: { vb: 24, mode: 'stroke', sw: 1.3, body: '<path d="M5 12h14"/>' },
  // 服务、钱包（计划 7）
  'pay-code': {
    vb: 24,
    mode: 'stroke',
    sw: 1.6,
    body: '<path d="M4 8.500V5a1 1 0 011-1h3.500M15.500 4H19a1 1 0 011 1v3.500M20 15.500V19a1 1 0 01-1 1h-3.500M8.500 20H5a1 1 0 01-1-1v-3.500"/><path d="M8 12.200l2.800 2.800L16 9.500"/>',
  },
  wallet: {
    vb: 24,
    mode: 'stroke',
    sw: 1.6,
    body: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="M20.500 9.500H16a2.500 2.500 0 000 5h4.500"/><circle cx="16.200" cy="12" r=".6" fill="currentColor"/>',
  },
  diamond: {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M7 4.500h10l3.500 5L12 20 3.500 9.500z"/><path d="M3.500 9.500h17M10 4.500L8.500 9.500 12 20l3.500-10.500L14 4.500"/>',
  },
  jar: {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M9 4.500h6l-.8 2.300c3 1 5.300 3.600 5.300 6.800 0 3.600-3.400 5.900-7.500 5.900s-7.500-2.300-7.500-5.900c0-3.200 2.300-5.800 5.300-6.800z"/><path d="M9.500 13.500c.6.9 1.500 1.400 2.500 1.400s1.900-.5 2.500-1.400"/>',
  },
  'family-card': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M4.300 9.400l9.600-5.500a1.500 1.500 0 012 .5l4.800 8.300a1.500 1.500 0 01-.5 2l-9.600 5.500a1.500 1.500 0 01-2-.5L3.800 11.400a1.500 1.500 0 01.5-2z"/><path d="M12.500 15.200l-2.600-1.800a1.500 1.500 0 011.700-2.300 1.500 1.500 0 012.700.9z"/>',
  },
  'pocket-money': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<rect x="4" y="7" width="16" height="12.500" rx="3"/><path d="M8 7l1.500-2.500h5L16 7M9 12.500c.8 1 1.800 1.500 3 1.500s2.200-.5 3-1.500"/>',
  },
  'pay-score': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M12 3.500l7.500 4.300v8.400L12 20.500l-7.500-4.300V7.800z"/><circle cx="12" cy="10.500" r="2"/><path d="M8.500 15.500c.8-1.300 2-2 3.500-2s2.700.7 3.500 2"/>',
  },
  'id-info': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<rect x="3.500" y="5.500" width="17" height="13" rx="2"/><circle cx="9" cy="10.800" r="1.900"/><path d="M6 15.800c.6-1.500 1.700-2.300 3-2.300s2.400.8 3 2.300M14.500 10h3M14.500 13.500h3"/>',
  },
  'customer-service': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M12 4a8 8 0 00-6.900 12l-1.100 3.600 3.700-1A8 8 0 1012 4z"/><path d="M8.600 12.300c.9 1.200 2 1.800 3.400 1.800s2.500-.6 3.400-1.800"/>',
  },
  camera: {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M4 8.500a1.500 1.500 0 011.500-1.500h2.300L9.300 5h5.400l1.500 2h2.300A1.500 1.500 0 0120 8.500v9a1.500 1.500 0 01-1.500 1.500h-13A1.500 1.500 0 014 17.500z"/><circle cx="12" cy="12.800" r="3.200"/>',
  },
  // 卡片详情：完整卡号（睁眼 / 闭眼）
  eye: {
    vb: 24,
    mode: 'stroke',
    sw: 1.6,
    body: '<path d="M2.500 12s3.500-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.800"/>',
  },
  'eye-off': {
    vb: 24,
    mode: 'stroke',
    sw: 1.6,
    body: '<path d="M3 9.500c2 2.300 5 3.800 9 3.800s7-1.500 9-3.800"/><path d="M6 12.200l-1.800 2.300M12 13.300v2.700M18 12.200l1.800 2.300"/>',
  },
  'help-circle': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<circle cx="12" cy="12" r="9"/><path d="M9.600 9.600a2.400 2.400 0 114 1.800c-.9.700-1.600 1.200-1.600 2.400"/><circle cx="12" cy="16.800" r=".6" fill="currentColor"/>',
  },
  'caret-down': { vb: 24, mode: 'fill', body: '<path d="M7 10l5 5 5-5z"/>' },
  'chevron-down': { vb: 24, mode: 'stroke', sw: 1.8, body: '<path d="M6 9l6 6 6-6"/>' },
  'shield-check': {
    vb: 24,
    mode: 'stroke',
    sw: 1.4,
    body: '<path d="M12 3.500l7 2.500v5.500c0 4.300-3 7.600-7 9-4-1.400-7-4.700-7-9V6z"/><path d="M8.800 12l2.300 2.300 4.200-4.300"/>',
  },
  // 服务页九宫格（都是自己画的普通图标，不用别家的标志）
  'svc-card': {
    vb: 24,
    mode: 'stroke',
    sw: 1.7,
    body: '<rect x="3.500" y="6" width="17" height="12" rx="1.500"/><path d="M3.500 10h17M14 14.500h3"/>',
  },
  'svc-drop': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M12 3.500c3.500 4 5.500 7 5.500 9.800a5.500 5.500 0 01-11 0C6.500 10.500 8.500 7.500 12 3.500z"/><path d="M10 14.500a2 2 0 002 2"/>' },
  'svc-shield': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M12 3.500l7 2.500v5.500c0 4.300-3 7.600-7 9-4-1.400-7-4.700-7-9V6z"/><path d="M12 8v8M8.500 12h7"/>' },
  'svc-phone': { vb: 24, mode: 'stroke', sw: 1.7, body: '<rect x="6.500" y="3" width="11" height="18" rx="2"/><path d="M10 9.500l2 2.300 2-2.300M10 12.500h4M12 11.800v3.700"/>' },
  'svc-leaf': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/>' },
  'svc-bell': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M6.500 16.500V11a5.500 5.500 0 0111 0v5.500l1.500 1.500H5z"/><path d="M10 20.500h4"/>' },
  'svc-city': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M3.500 20.500h17M5.500 20.500V9l5-3v14.500M10.500 20.500V4l8 4v12.500M13.500 10h2M13.500 13.500h2M7.500 12h1"/>' },
  'svc-heart': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M12 19.500l-6.500-6.300a4.200 4.200 0 016-5.800l.5.5.5-.5a4.200 4.200 0 016 5.800z"/>' },
  'svc-medical': { vb: 24, mode: 'stroke', sw: 1.7, body: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M12 8.500v7M8.500 12h7"/>' },
  'svc-compass': { vb: 24, mode: 'stroke', sw: 1.7, body: '<circle cx="12" cy="12" r="8.500"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>' },
  'svc-train': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M4 9h9M6 13h11M4 17h13M15 6l5 3-5 3"/>' },
  'svc-ride': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M5 9.500a7 7 0 0114 0V17a2 2 0 01-2 2H7a2 2 0 01-2-2z"/><path d="M9 14.500h6"/>' },
  'svc-hotel': { vb: 24, mode: 'stroke', sw: 1.7, body: '<path d="M3.500 19V6M3.500 15.500h17V19M20.500 15.500v-3a2.500 2.500 0 00-2.500-2.500h-7v5.500"/><circle cx="7.500" cy="12" r="1.700"/>' },
  'file-txt': {
    vb: 24,
    mode: 'fill',
    body: '<path style="fill:var(--wx-file-txt)" d="M5.5 1.5h9l5 5v16h-14z"/><path style="fill:var(--wx-cell-bg);opacity:.45" d="M14.5 1.5v5h5z"/><path style="stroke:var(--wx-cell-bg)" stroke-width="1.2" stroke-linecap="round" d="M8.5 11h7M8.5 14h7M8.5 17h4.5"/>',
  },
  // 计划 8：微信团队的头像（自己画的：绿底、一个白色对话泡，不照微信 logo 画）
  'team-logo': {
    vb: 48,
    mode: 'fill',
    body:
      '<rect width="48" height="48" style="fill:var(--wx-green)"/>' +
      '<path style="fill:#fff" d="M24 11c-8.300 0-15 5.600-15 12.500 0 3.900 2.100 7.300 5.400 9.600l-1.300 4.700 5.400-2.900c1.700.5 3.500.8 5.500.8 8.300 0 15-5.600 15-12.500S32.300 11 24 11z"/>' +
      '<g style="fill:var(--wx-green)"><circle cx="18.500" cy="23.500" r="1.900"/><circle cx="29.500" cy="23.500" r="1.900"/></g>',
  },
  // 添加朋友页每一行的图标（线条，颜色由外面定）
  'af-scan': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M9 4.500H6.500a2 2 0 00-2 2V9M15 4.500h2.500a2 2 0 012 2V9M9 19.500H6.500a2 2 0 01-2-2V15M15 19.500h2.500a2 2 0 002-2V15"/><circle cx="12" cy="12" r="3"/>',
  },
  'af-phone': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="4.500" y="3" width="15" height="18" rx="2"/><path d="M9.500 8.200c.6 2.800 2.500 5 5.200 6.300l1.100-1.300-1.500-1.200-.8.700c-1-.6-1.800-1.400-2.300-2.400l.7-.8-1.100-1.500z"/>',
  },
  'af-radar': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.500"/>',
  },
  'af-work': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M11 4.500c-4.400 0-8 3-8 6.800 0 2 1 3.800 2.700 5l-.6 2.300 2.700-1.400c1 .3 2.100.5 3.200.5"/><circle cx="16.500" cy="15.500" r="4.500"/><path d="M14.800 15.500h3.400M16.500 13.800v3.400"/>',
  },
  'af-face': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<circle cx="9" cy="8" r="3.500"/><path d="M3 19.500c.5-3.500 3-5.500 6-5.500s5.500 2 6 5.500z"/><path d="M15.500 5a3.500 3.500 0 010 6.500M17.500 14.500c2 .8 3.200 2.500 3.500 5"/>',
  },
  'af-official': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="4.500" y="3.500" width="15" height="17" rx="2"/><path d="M8 8.500h8M8 12h8M8 15.500h5"/>',
  },
  // 通讯录：服务号（2025 起和公众号分开）
  'service-account': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M5 6.500a2 2 0 012-2h10a2 2 0 012 2v8a2 2 0 01-2 2h-5l-4 3v-3H7a2 2 0 01-2-2z"/><path d="M9 10.500l2 2 4-4"/>',
  },
  // 资料页：发消息、音视频通话
  'msg-bubble': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M12 4.500c-4.700 0-8.500 3.100-8.500 7 0 2.200 1.200 4.200 3.200 5.500l-.7 2.500 3-1.600c.9.200 1.900.4 3 .4 4.700 0 8.500-3.100 8.500-6.900S16.700 4.500 12 4.500z"/>',
  },
  'av-call': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M6.500 4.500l2.300-.4 1.600 3.800-1.700 1.300c.9 2 2.400 3.600 4.300 4.500l1.300-1.700 3.800 1.600-.4 2.300c-.2 1-1.100 1.700-2.100 1.600C10.200 17.200 6.800 13.800 6.300 8.600c-.1-1 .6-1.900 1.600-2.100"/><path d="M15 4.500l2 2-2 2M17 6.500h-4"/>',
  },
  // 聊天记录管理、备份与恢复（计划 10）
  'chat-transfer': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M9 4.500H6.500a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2V15"/><rect x="9" y="4.500" width="10.500" height="10.500" rx="1.500"/><path d="M12 9.800h4.500M14.500 7.800l2 2-2 2"/>',
  },
  'backup-clock': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M4.600 9.500A8 8 0 114 12"/><path d="M4.200 5.500v4.200h4.200"/><path d="M12 7.500V12l3 2"/>',
  },
  'backup-clock-lg': {
    vb: 24,
    mode: 'stroke',
    sw: 1.1,
    body: '<path d="M4.600 9.500A8 8 0 114 12"/><path d="M4.200 5.500v4.200h4.200"/><path d="M12 7.500V12l3 2"/>',
  },
  monitor: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="3.500" y="4.500" width="17" height="11.500" rx="1.500"/><path d="M9 20h6M12 16v4"/>',
  },
  devices: {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<path d="M14 17H5a1.500 1.500 0 01-1.500-1.500v-9A1.500 1.500 0 015 5h12a1.500 1.500 0 011.500 1.500V9"/><path d="M7 20h7"/><rect x="15" y="10.500" width="6" height="9.500" rx="1.200"/>',
  },
  'phone-in': {
    vb: 24,
    mode: 'stroke',
    sw: 1.5,
    body: '<rect x="6.500" y="3" width="11" height="18" rx="2"/><path d="M12 7v7M9.300 11.500L12 14.200l2.700-2.700M10.500 18h3"/>',
  },
  // "选择指令"里的指令图标（设计文档 6.8）：继续 ▷、快点和慢点是表盘、停 ⏸、跳章是书签、重来是转圈的箭头
  'cmd-play': { vb: 24, mode: 'stroke', sw: 1.5, body: '<path d="M8 5.500v13l10.500-6.500z"/>' },
  'cmd-fast': { vb: 24, mode: 'stroke', sw: 1.5, body: '<path d="M4 17a8 8 0 0116 0"/><path d="M12 17l4.500-5"/>' },
  'cmd-slow': { vb: 24, mode: 'stroke', sw: 1.5, body: '<path d="M4 17a8 8 0 0116 0"/><path d="M12 17L7.500 12"/>' },
  'cmd-pause': { vb: 24, mode: 'stroke', sw: 1.8, body: '<path d="M9 6v12M15 6v12"/>' },
  'cmd-jump': { vb: 24, mode: 'stroke', sw: 1.5, body: '<path d="M7 4h10v16l-5-4-5 4z"/>' },
  'cmd-redo': { vb: 24, mode: 'stroke', sw: 1.5, body: '<path d="M19 12a7 7 0 1 1-2.050-4.950"/><path d="M16.950 3.500v3.550h-3.550"/>' },
  // 裁剪头像页底下的"还原"（带箭头的表）和"旋转"（方块加转向箭头），照安卓微信
  'crop-reset': { vb: 24, mode: 'stroke', sw: 1.6, body: '<path d="M4.500 12a7.500 7.500 0 102.200-5.300"/><path d="M4 4v3.500h3.500"/><path d="M12 8v4.200l2.800 1.800"/>' },
  'crop-rotate': { vb: 24, mode: 'stroke', sw: 1.6, body: '<rect x="4" y="10" width="10" height="10" rx="1"/><path d="M10 4.500h4.500a5 5 0 015 5V12"/><path d="M17 9.500l2.500 2.500 2.500-2.500"/>' },
}

const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 24 })
const def = computed(() => ICONS[props.name] ?? ICONS['more']!)
</script>

<template>
  <svg
    :width="size"
    :height="size"
    :viewBox="`0 0 ${def.vb} ${def.vb}`"
    :fill="def.mode === 'stroke' ? 'none' : 'currentColor'"
    :stroke="def.mode === 'stroke' ? 'currentColor' : 'none'"
    :stroke-width="def.sw"
    stroke-linecap="round"
    stroke-linejoin="round"
    style="display: block; flex: none"
    v-html="def.body"
  />
</template>
