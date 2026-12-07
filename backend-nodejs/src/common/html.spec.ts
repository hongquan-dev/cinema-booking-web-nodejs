import { escapeHtml } from './html';
import { likeContaining, likeContainingOrNull, LIKE_ESCAPE } from './sql-like';

describe('escapeHtml (OWASP A05-1/A05-2)', () => {
  it('escapes & < > " and \'', () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
    );
  });

  it('keeps ordinary text (Vietnamese included) and maps null to an empty string', () => {
    expect(escapeHtml('Nguyễn Văn A')).toBe('Nguyễn Văn A');
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });

  it('escapes a quote that would break out of an attribute', () => {
    expect(escapeHtml("x' onmouseover='alert(1)")).not.toContain("'");
  });
});

describe('likeContaining (OWASP A05-3)', () => {
  it('escapes %, _ and \\ and wraps the value in %', () => {
    expect(likeContaining('50%_off\\')).toBe('%50\\%\\_off\\\\%');
    expect(likeContainingOrNull(null)).toBeNull();
    expect(likeContainingOrNull('a_b')).toBe('%a\\_b%');
    expect(LIKE_ESCAPE).toBe("ESCAPE '\\'");
  });
});
