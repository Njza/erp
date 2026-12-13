import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../core/auth';

interface BillSummary { id: number; no: string; date: string; customer: string; handler: string; total: number; printCount: number }
const EMPTY = { items: [] as BillSummary[], total: 0, pageSize: 20 };

/** The dialog that lists saved bills. The page that shows it decides what 修改, 打印 and 下载PDF do. */
@Component({
  selector: 'app-bill-history',
  imports: [FormsModule],
  template: `
    <dialog #dialog>
      <h2>{{ search() ? '历史记录' : q + ' 的历史单据' }}</h2>
      @if (search()) {
        <form class="search" (ngSubmit)="load(1)">
          <input name="q" [(ngModel)]="q" placeholder="单据编号、使用单位、经手人或维修安装员" aria-label="搜索单据编号、使用单位、经手人或维修安装员">
          <button>搜索</button>
        </form>
      }
      <table class="scroll">
        <thead><tr><th>单据编号</th><th>日期</th><th>使用单位</th><th>经手人</th><th class="r">合计</th><th>打印</th><th></th></tr></thead>
        <tbody>
          @for (b of list().items; track b.id) {
            <tr>
              <td>{{ b.no }}</td><td>{{ b.date }}</td><td>{{ b.customer }}</td><td>{{ b.handler }}</td>
              <td class="r">{{ +b.total.toFixed(2) }}</td>
              <td [class.unprinted]="!b.printCount">{{ b.printCount ? '已打印 ' + b.printCount + ' 次' : '未打印' }}</td>
              <!-- Printing and the PDF use the sheet of the print page, so every action opens the bill there. -->
              <td class="actions">
                <button (click)="pick.emit({ bill: b.id })">{{ canWrite ? '修改' : '打开' }}</button>
                <button (click)="pick.emit({ bill: b.id, then: 'print' })">打印</button>
                <button [disabled]="busy()" (click)="pick.emit({ bill: b.id, then: 'pdf' })">下载PDF</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="muted">没有单据。</td></tr>
          }
        </tbody>
      </table>
      <menu>
        <span class="muted">共 {{ list().total }} 张，第 {{ page }} / {{ pages() }} 页</span>
        <button type="button" [disabled]="page <= 1" (click)="load(page - 1)">上一页</button>
        <button type="button" [disabled]="page >= pages()" (click)="load(page + 1)">下一页</button>
        <button type="button" (click)="dialog.close()">关闭</button>
      </menu>
    </dialog>
  `,
  styles: `
    dialog { width: min(100%, 980px); } /* room for three buttons per row */
    .search { display: flex; gap: 8px; margin-bottom: 12px; }
    .search input { flex: 1; padding: 7px 9px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--text); }
    .r { text-align: right; }
    .unprinted { color: var(--danger); }
    menu { align-items: center; }
    menu span { margin-right: auto; }
  `,
})
export class BillHistory {
  search = input(false); // with a search box; without one the list is the bills of the name given to show()
  busy = input(false);
  pick = output<{ bill: number; then?: 'print' | 'pdf' }>();

  private http = inject(HttpClient);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  canWrite = inject(AuthService).has('bill.write');
  // shortcut: the server search matches any part of the number, customer, handler or installer,
  // so a name inside a longer name also lists that one's bills; add exact-name filters if it confuses people.
  q = '';
  page = 1;
  list = signal(EMPTY);
  pages() { return Math.max(1, Math.ceil(this.list().total / this.list().pageSize)); }

  show(name?: string) {
    if (name !== undefined) { this.q = name; this.list.set(EMPTY); }
    this.dialog().nativeElement.showModal();
    this.load(1);
  }

  close() { this.dialog().nativeElement.close(); }

  load(page: number) {
    this.page = page;
    this.http.get<typeof EMPTY>('/api/parts-bills', { params: { q: this.q, page } }).subscribe(r => this.list.set(r));
  }
}
