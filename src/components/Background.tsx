export default function Background() {
  return (
    <>
      <div className="bg-scene" aria-hidden="true" />
      {/* 环境光：两团柔光极慢漂移（约 40 秒一个来回），让画面「活着」又几乎察觉不到 */}
      <div className="bg-drift" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="bg-grain" aria-hidden="true" />
    </>
  );
}
