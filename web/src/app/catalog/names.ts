import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, OnInit, computed, inject, input, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BillHistory } from '../billing/bill-history';
import { AuthService } from '../core/auth';
import { NotifyService } from '../core/notify';

interface Item { id: number; name: string; unit?: string }

/** One editable list of names from the API (customers, people, products): add, rename, search, delete. */
@Component({
  selector: 'app-name-list',
  imports: [FormsModule, BillHistory],
  template: `
    <header class="page-head">
      <h1>{{ title() }}</h1>
      <button class="primary" (click)="open()">新建{{ noun() }}</button>
    </header>

    <label>搜索 <input type="search" [name]="noun() + 'Q'" [ngModel]="q()" (ngModelChange)="q.set($event)" [placeholder]="'输入' + noun() + '名称'"></label>

    <table>
      <thead><tr><th>{{ noun() }}名称</th>@if (unit()) { <th>单位</th> }<th></th></tr></thead>
      <tbody>
        @for (n of shown(); track n.id) {
          <tr>
            <td>{{ n.name }}</td>
            @if (unit()) { <td>{{ n.unit }}</td> }
            <td class="actions">
              @if (canSeeBills && !unit()) {
                <button (click)="history.show(n.name)">历史单据</button>
              }
              <button (click)="open(n)">编辑</button>
              <button (click)="remove(n)">删除</button>
            </td>
          </tr>
        } @empty {
          <tr><td [attr.colspan]="unit() ? 3 : 2" class="muted">{{ names().length ? '没有匹配的' + noun() + '。' : '还没有' + noun() + '。' }}</td></tr>
        }
      </tbody>
    </table>
    <p class="muted">共 {{ names().length }} 个{{ unit() ? '产品。产品不带价格，价格在每张单据上填写。在单据上填了这里没有的配件' : '。在单据上填了这里没有的名称' }}，保存单据时会自动加进来。</p>

    <app-bill-history #history (pick)="router.navigate(['/'], { queryParams: $event })" />

    <dialog #dialog>
      <form ngNativeValidate (ngSubmit)="save()">
        <h2>{{ form.id ? '编辑' : '新建' }}{{ noun() }}</h2>
        <label>{{ noun() }}名称 <input name="name" [(ngModel)]="form.name" required maxlength="100"></label>
        @if (unit()) {
          <label>单位 <input name="unit" [(ngModel)]="form.unit" required maxlength="10" placeholder="台、个、条…"></label>
        }
        <menu>
          <button type="button" (click)="dialog.close()">取消</button>
          <button class="primary">保存</button>
        </menu>
      </form>
    </dialog>
  `,
  styles: `:host { display: block; margin-bottom: 32px; }`,
})
export class NameList implements OnInit {
  url = input.required<string>();
  title = input.required<string>();
  noun = input.required<string>(); // 客户, 经手人, 维修安装员, 产品
  unit = input(false); // products: each name has a unit, and no bill history

  private http = inject(HttpClient);
  private notify = inject(NotifyService);
  private dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  canSeeBills = inject(AuthService).has('bill.read');
  router = inject(Router);
  names = signal<Item[]>([]);
  q = signal('');
  shown = computed(() => {
    const term = this.q().trim().toLowerCase();
    return term ? this.names().filter(n => n.name.toLowerCase().includes(term)) : this.names();
  });
  form = { id: 0, name: '', unit: '' };

  ngOnInit() { this.load(); } // inputs are not set yet in the constructor

  load() { this.http.get<Item[]>(this.url()).subscribe(n => this.names.set(n)); }

  open(n?: Item) {
    this.form = { id: 0, name: '', unit: '', ...n };
    this.dialog().nativeElement.showModal();
  }

  async save() {
    const { id, name, unit } = this.form;
    const body = this.unit() ? { name, unit } : { name };
    const request = id ? this.http.put(`${this.url()}/${id}`, body) : this.http.post(this.url(), body);
    try { await firstValueFrom(request); } catch { return; } // the interceptor already showed the error
    this.dialog().nativeElement.close();
    this.notify.success(`${this.noun()}已保存。`);
    this.load();
  }

  async remove(n: Item) {
    if (!confirm(`确定删除${this.noun()}“${n.name}”吗？\n它不再出现在提示里，已保存的单据不受影响。以后再用到这个名称时会自动恢复。`)) return;
    try { await firstValueFrom(this.http.delete(`${this.url()}/${n.id}`)); } catch { return; }
    this.notify.success(`${this.noun()}已删除。`);
    this.load();
  }
}

@Component({
  imports: [NameList],
  template: `<app-name-list url="/api/products" title="产品管理" noun="产品" [unit]="true" />`,
})
export class Products {}

@Component({
  imports: [NameList],
  template: `<app-name-list url="/api/names/customer" title="客户管理" noun="客户" />`,
})
export class Customers {}

@Component({
  imports: [NameList],
  template: `
    <app-name-list url="/api/names/handler" title="经手人" noun="经手人" />
    <app-name-list url="/api/names/installer" title="维修安装员" noun="维修安装员" />
  `,
})
export class Staff {}
