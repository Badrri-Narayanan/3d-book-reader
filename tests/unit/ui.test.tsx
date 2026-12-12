import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Bookshelf } from '../../src/components/bookshelf/Bookshelf';
import { BottomBar } from '../../src/components/reader-toolbar/BottomBar';
import { ThemeSwitch } from '../../src/components/reader-toolbar/ThemeSwitch';
import { useBookStore } from '../../src/store/bookStore';
import { useReaderStore } from '../../src/store/readerStore';
import { useThemeStore } from '../../src/store/themeStore';

beforeEach(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
});

describe('Bookshelf', () => {
  it('shows the empty state and the sample book', () => {
    useBookStore.setState({ books: [], loaded: true });
    render(<Bookshelf />);
    expect(screen.getByText(/Your shelf is waiting/)).toBeInTheDocument();
    expect(screen.getByTestId('book-sample')).toBeInTheDocument();
  });

  it('filters by search and shows progress', () => {
    useBookStore.setState({
      loaded: true,
      books: [
        { id: 'a', format: 'pdf', title: 'Moby Dick', author: 'Melville', fileName: 'a.pdf', fileSize: 1, pageCount: 3, pageAspect: 0.7, addedAt: 1, progress: 0.5 },
        { id: 'b', format: 'epub', title: 'Emma', author: 'Austen', fileName: 'b.epub', fileSize: 1, pageCount: 0, pageAspect: 0.66, addedAt: 2 },
      ],
    });
    render(<Bookshelf />);
    expect(screen.getByTestId('book-a')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search title or author/), { target: { value: 'austen' } });
    expect(screen.queryByTestId('book-a')).not.toBeInTheDocument();
    expect(screen.getByTestId('book-b')).toBeInTheDocument();
  });
});

describe('Reader controls', () => {
  it('offers accessible page navigation that calls the navigator', () => {
    const next = vi.fn();
    const prev = vi.fn();
    useReaderStore.setState({ pageCount: 10, position: 2, isOpen: true, layout: 'double', nav: { next, prev, goToPage: vi.fn(), syncTo: vi.fn(), open: vi.fn(), close: vi.fn() } });
    render(<BottomBar hidden={false} onToggleBookmark={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(next).toHaveBeenCalledOnce();
    expect(prev).toHaveBeenCalledOnce();
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Page 4 of 10');
  });

  it('switches theme without touching reader state', async () => {
    useReaderStore.setState({ position: 7 });
    render(<ThemeSwitch />);
    fireEvent.click(screen.getByRole('radio', { name: 'Stylized' }));
    await waitFor(() => expect(useThemeStore.getState().theme).toBe('stylized'));
    expect(useReaderStore.getState().position).toBe(7);
  });
});
