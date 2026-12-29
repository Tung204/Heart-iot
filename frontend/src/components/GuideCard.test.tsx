import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { careGuide } from '@heart-iot/contracts/care-guides';
import { GuideCard } from './GuideCard';

describe('GuideCard', () => {
  it('khẩn cấp: câu gọi 115 đứng trước các bước, có nút gọi thật; đủ bước, điều nên tránh và nguồn', () => {
    const guide = careGuide('dot-quy');
    render(<GuideCard guide={guide} />);
    const call = screen.getByRole('link', { name: 'Gọi 115' });
    expect(call).toHaveAttribute('href', 'tel:115');
    const first = screen.getByText(guide.steps[0]!);
    expect(call.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const text of [...guide.steps, ...guide.avoid]) expect(screen.getByText(text)).toBeInTheDocument();
    for (const source of guide.sources) {
      expect(screen.getByRole('link', { name: source.publisher })).toHaveAttribute('href', source.url);
    }
  });

  it('không khẩn cấp thì không có nút gọi 115', () => {
    render(<GuideCard guide={careGuide('cat-thuoc')} />);
    expect(screen.queryByRole('link', { name: 'Gọi 115' })).not.toBeInTheDocument();
  });
});
