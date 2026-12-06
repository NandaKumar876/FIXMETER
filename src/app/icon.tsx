import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', backgroundColor: '#5848dc', borderRadius: 15 }}>
      <div style={{ display: 'flex', width: 29, height: 34 }}>
        <div style={{ display: 'flex', width: 8, borderRadius: 3, background: '#fff' }} />
        <div style={{ display: 'flex', flexDirection: 'column', width: 21 }}>
          <div style={{ display: 'flex', width: 21, height: 8, borderRadius: 3, background: '#fff' }} />
          <div style={{ display: 'flex', width: 16, height: 8, marginTop: 7, borderRadius: 3, background: '#c9ffee' }} />
        </div>
      </div>
    </div>,
    size,
  );
}
