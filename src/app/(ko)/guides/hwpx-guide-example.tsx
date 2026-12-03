// Read-only guide preview of public/examples/mdview-meeting-sample.hwpx.
// Browser-verified contents: native HWPX import and actual .md export.
function MeetingSample({ original }: { original: boolean }) {
  return (
    <figure>
      <figcaption>{original ? '변환 전 · 한글 회의록 (재현)' : '변환 후 · MDView에 열린 내용'}</figcaption>
      <div className={original ? 'guide-hwpx-paper guide-hwpx-original' : 'guide-hwpx-paper'}>
        <p>주간 회의록</p>
        <p>결정 사항</p>
        <p>• 초안 검토 후 공유</p>
        <table aria-label={original ? '원본 회의록의 할 일 표' : '변환된 회의록의 할 일 표'}>
          <thead><tr><th scope="col">할 일</th><th scope="col">기한</th></tr></thead>
          <tbody><tr><td>초안 정리</td><td>금요일</td></tr></tbody>
        </table>
      </div>
    </figure>
  );
}

export function HwpxGuideExample() {
  return (
    <div className="guide-comparison guide-hwpx-example">
      <MeetingSample original />
      <MeetingSample original={false} />
    </div>
  );
}
