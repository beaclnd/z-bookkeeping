/**
 * 统一的触感反馈。多数安卓手机的震动马达要 15 毫秒以上才感觉得到，
 * 以前各处直接调用 navigator.vibrate(3–8) 在很多机型上等于没有震动。整体调轻调重只改这里。
 *
 * 安卓里没装 Chrome、App 改用系统 WebView 打开时，还需要 APK 申请 VIBRATE 权限（见 android/app/src/main/AndroidManifest.xml）。
 */
const PATTERNS = {
  /** 拖动刻度、滑动选择：会连续触发，保持最轻 */
  tick: 12,
  /** 普通点按：键盘、选项、打开面板 */
  tap: 18,
  /** 状态切换：翻页、换月、关闭面板、删除、算出结果 */
  select: 26,
  /** 完成：保存成功、点亮星、收藏画报、确认操作 */
  success: [24, 60, 40],
  /** 惊喜：幸运流星 */
  celebrate: [20, 50, 28, 50, 48],
  /** 被拒绝：提交不合法 */
  reject: [30, 50, 30],
} satisfies Record<string, number | number[]>;

export type HapticKind = keyof typeof PATTERNS;

export function haptic(kind: HapticKind) {
  try {
    navigator.vibrate?.(PATTERNS[kind]);
  } catch {
    /* 不支持或被浏览器拦截时忽略 */
  }
}
