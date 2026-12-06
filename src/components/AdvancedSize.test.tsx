// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AdvancedSize } from './AdvancedSize';
import { DownloadButton } from './DownloadButton';

afterEach(cleanup);
const base = { sheets: 14, paper: 'A4' as const, onChange: () => {}, footprintCm: [115, 61] as [number, number] };

describe('AdvancedSize', () => {
  it('is collapsed on first render', () => {
    render(<AdvancedSize {...base} messages={[]} />);
    expect(screen.queryByRole('slider')).toBeNull();
  });
  it('shows warning messages once opened', () => {
    render(<AdvancedSize {...base} sheets={45} messages={['Huge (45 sheets): needs a clear floor of 240 × 300 cm']} />);
    fireEvent.click(screen.getByRole('button', { name: /advanced size/i }));
    expect(screen.getByRole('slider')).toBeTruthy();
    expect(screen.getByText(/240 × 300 cm/)).toBeTruthy();
  });
});

describe('DownloadButton', () => {
  it('is disabled when blocked', () => {
    render(<DownloadButton verdict="block" busy={false} onClick={() => {}} />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });
  it('says Generate anyway on a warning', () => {
    render(<DownloadButton verdict="warn" busy={false} onClick={() => {}} />);
    expect(screen.getByRole('button', { name: /generate anyway/i })).toBeTruthy();
  });
  it('says Download PDF when ok', () => {
    render(<DownloadButton verdict="ok" busy={false} onClick={() => {}} />);
    expect(screen.getByRole('button', { name: /download pdf/i })).toBeTruthy();
  });
});
