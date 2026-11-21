/**
 * Minimal port of Spring Data's PageRequest / Page.
 *
 *   const pr = PageRequest.of(page - 1, size);          // throws like Spring on bad input
 *   const [rows, total] = await repo.findAndCount({ skip: pr.offset, take: pr.size, order: ... });
 *   const p = new Page(rows, pr, total);
 *   p.getContent(), p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages(), p.isEmpty()
 *
 * If a Java controller returns a Page object directly, return page.toJSON-compatible
 * object via `page.toSpringJson()` to get the same JSON Spring Boot 3.4 writes for PageImpl.
 */
export class PageRequest {
  private constructor(
    public readonly page: number,
    public readonly size: number,
  ) {}

  static of(page: number, size: number) {
    if (page < 0) throw new Error('Page index must not be less than zero');
    if (size < 1) throw new Error('Page size must not be less than one');
    return new PageRequest(page, size);
  }

  get offset() {
    return this.page * this.size;
  }
}

export class Page<T> {
  constructor(
    public readonly content: T[],
    public readonly pageable: PageRequest,
    public readonly total: number,
  ) {}

  getContent() {
    return this.content;
  }
  getNumber() {
    return this.pageable.page;
  }
  getSize() {
    return this.pageable.size;
  }
  getTotalElements() {
    return this.total;
  }
  getTotalPages() {
    return this.pageable.size === 0 ? 1 : Math.ceil(this.total / this.pageable.size);
  }
  getNumberOfElements() {
    return this.content.length;
  }
  isEmpty() {
    return this.content.length === 0;
  }
  isFirst() {
    return this.pageable.page === 0;
  }
  isLast() {
    return this.pageable.page + 1 >= this.getTotalPages();
  }
  map<R>(fn: (t: T) => R): Page<R> {
    return new Page(this.content.map(fn), this.pageable, this.total);
  }

  /** JSON written by Spring Boot 3.4 when a PageImpl is serialized directly (unsorted). */
  toSpringJson() {
    const sort = { empty: true, sorted: false, unsorted: true };
    return {
      content: this.content,
      pageable: {
        pageNumber: this.pageable.page,
        pageSize: this.pageable.size,
        sort,
        offset: this.pageable.offset,
        paged: true,
        unpaged: false,
      },
      last: this.isLast(),
      totalElements: this.total,
      totalPages: this.getTotalPages(),
      size: this.pageable.size,
      number: this.pageable.page,
      sort,
      first: this.isFirst(),
      numberOfElements: this.content.length,
      empty: this.isEmpty(),
    };
  }
}
