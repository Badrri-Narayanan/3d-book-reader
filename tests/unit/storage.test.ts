import { describe, expect, it } from 'vitest';
import { IndexedDbService } from '../../src/services/storage/IndexedDbService';
import type { BookRecord } from '../../src/types/book';

const book = (id: string): BookRecord => ({ id, format: 'pdf', title: `Book ${id}`, author: 'A', fileName: `${id}.pdf`, fileSize: 3, pageCount: 10, pageAspect: 0.7, addedAt: Date.now() });

describe('IndexedDbService', () => {
  it('stores books with their files, progress and bookmarks, and deletes them together', async () => {
    await IndexedDbService.addBookWithFile(book('b1'), new Blob(['abc']));
    await IndexedDbService.addBookWithFile(book('b2'), new Blob(['def']));
    expect((await IndexedDbService.listBooks()).map((b) => b.id).sort()).toEqual(['b1', 'b2']);
    // (jsdom Blobs don't survive fake-indexeddb's structured clone intact; presence is what matters here.)
    expect(await IndexedDbService.getFile('b1')).toBeDefined();

    await IndexedDbService.putProgress({ bookId: 'b1', location: { kind: 'page', page: 4 }, pageIndex: 4, pageCount: 10, updatedAt: 1 });
    await IndexedDbService.putBookmark({ id: 'm1', bookId: 'b1', location: { kind: 'page', page: 2 }, pageIndex: 2, label: 'p2', createdAt: 1 });
    await IndexedDbService.putBookmark({ id: 'm2', bookId: 'b2', location: { kind: 'page', page: 1 }, pageIndex: 1, label: 'p1', createdAt: 1 });
    expect((await IndexedDbService.getProgress('b1'))?.pageIndex).toBe(4);
    expect((await IndexedDbService.listBookmarks('b1')).map((b) => b.id)).toEqual(['m1']);

    await IndexedDbService.deleteBook('b1');
    expect(await IndexedDbService.getBook('b1')).toBeUndefined();
    expect(await IndexedDbService.getFile('b1')).toBeUndefined();
    expect(await IndexedDbService.getProgress('b1')).toBeUndefined();
    expect(await IndexedDbService.listBookmarks('b1')).toEqual([]);
    expect((await IndexedDbService.listBookmarks('b2')).length).toBe(1);

    await IndexedDbService.clearReadingData();
    expect(await IndexedDbService.listBookmarks('b2')).toEqual([]);
    expect(await IndexedDbService.getBook('b2')).toBeDefined();
  });
});
