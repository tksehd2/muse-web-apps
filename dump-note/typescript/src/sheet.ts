export interface SettingsSheetOptions {
  overlayEl: HTMLElement;
  buildVersion?: string;
  onBackup: () => void;
  onRestoreFile: (file: File) => void;
}

export class SettingsSheet {
  private readonly overlayEl: HTMLElement;
  private readonly sheetEl: HTMLElement;
  private readonly fileInputEl: HTMLInputElement;
  private closeTimer = 0;
  private isOpen = false;
  private dragStartY = 0;
  private dragOffsetY = 0;
  private dragging = false;

  constructor(options: SettingsSheetOptions) {
    this.overlayEl = options.overlayEl;

    const sheet = document.createElement('div');
    sheet.className = 'bottom-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', '메뉴');
    this.sheetEl = sheet;

    const notice = document.createElement('p');
    notice.className = 'sheet-notice';
    notice.textContent =
      '기록은 이 기기에만 저장됩니다. 앱을 삭제하기 전에 백업해 주세요. JSON 파일은 암호화되지 않습니다.';

    const backupBtn = document.createElement('button');
    backupBtn.type = 'button';
    backupBtn.className = 'sheet-item';
    backupBtn.textContent = 'JSON 백업';
    backupBtn.addEventListener('click', () => {
      this.close();
      options.onBackup();
    });

    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'sheet-item';
    restoreBtn.textContent = 'JSON 복원';

    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.accept = '.json,application/json';
    this.fileInputEl.className = 'sr-file-input';
    this.fileInputEl.tabIndex = -1;
    this.fileInputEl.setAttribute('aria-hidden', 'true');
    this.fileInputEl.addEventListener('change', () => {
      const file = this.fileInputEl.files?.[0];
      this.fileInputEl.value = '';
      if (file) {
        options.onRestoreFile(file);
      }
    });
    // iOS Safari は display:none 内の file input への click() を無視する場合があるため body 直下に配置する
    document.body.append(this.fileInputEl);

    restoreBtn.addEventListener('click', () => {
      this.fileInputEl.click();
      this.close();
    });

    const versionEl = document.createElement('p');
    versionEl.className = 'sheet-version';
    versionEl.textContent = options.buildVersion ?? __BUILD_VERSION__;

    sheet.append(notice, backupBtn, restoreBtn, versionEl);
    this.overlayEl.replaceChildren(sheet);

    // シートを下にスワイプして閉じる操作に対応する
    sheet.addEventListener(
      'touchstart',
      (e) => {
        if (!this.isOpen || e.touches.length !== 1) return;
        const touch = e.touches[0];
        if (!touch) return;
        this.dragStartY = touch.clientY;
        this.dragOffsetY = 0;
        this.dragging = true;
        sheet.style.transition = 'none';
      },
      { passive: true },
    );

    sheet.addEventListener(
      'touchmove',
      (e) => {
        if (!this.dragging || e.touches.length !== 1) return;
        const touch = e.touches[0];
        if (!touch) return;
        const dy = Math.max(0, touch.clientY - this.dragStartY);
        this.dragOffsetY = dy;
        if (dy > 0) {
          sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
        }
      },
      { passive: true },
    );

    const endDrag = (): void => {
      if (!this.dragging) return;
      this.dragging = false;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (this.dragOffsetY >= 64) {
        this.close();
      }
      this.dragOffsetY = 0;
    };

    sheet.addEventListener('touchend', endDrag, { passive: true });
    sheet.addEventListener('touchcancel', endDrag, { passive: true });

    this.overlayEl.addEventListener('click', (e) => {
      if (e.target === this.overlayEl) {
        this.close();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });
  }

  open(): void {
    window.clearTimeout(this.closeTimer);
    this.isOpen = true;
    this.sheetEl.style.transition = '';
    this.sheetEl.style.transform = '';
    this.overlayEl.hidden = false;
    this.overlayEl.classList.remove('is-open');
    // 初期位置（画面下外）を確定させてから次フレームでスライドアップさせる
    void this.sheetEl.offsetHeight;
    this.overlayEl.classList.add('is-open');
  }

  close(): void {
    if (!this.isOpen && this.overlayEl.hidden) return;
    this.isOpen = false;
    this.dragging = false;
    this.sheetEl.style.transition = '';
    this.sheetEl.style.transform = '';
    this.overlayEl.classList.remove('is-open');

    window.clearTimeout(this.closeTimer);
    const finish = (): void => {
      window.clearTimeout(this.closeTimer);
      this.sheetEl.removeEventListener('transitionend', onEnd);
      if (!this.isOpen) {
        this.overlayEl.hidden = true;
      }
    };
    const onEnd = (e: TransitionEvent): void => {
      if (e.target === this.sheetEl && e.propertyName === 'transform') {
        finish();
      }
    };
    this.sheetEl.addEventListener('transitionend', onEnd);
    this.closeTimer = window.setTimeout(finish, 240);
  }
}

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export class ToastPresenter {
  private readonly el: HTMLElement;
  private showTimer = 0;
  private hideTimer = 0;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  hide(): void {
    window.clearTimeout(this.showTimer);
    window.clearTimeout(this.hideTimer);
    this.el.classList.remove('is-visible');
    this.hideTimer = window.setTimeout(() => {
      this.el.hidden = true;
      this.el.classList.remove('has-action');
      this.el.replaceChildren();
    }, 220);
  }

  show(message: string, options?: ToastOptions): void {
    window.clearTimeout(this.showTimer);
    window.clearTimeout(this.hideTimer);

    const textEl = document.createElement('span');
    textEl.className = 'toast-text';
    textEl.textContent = message;

    const hasAction = Boolean(options?.actionLabel && options.onAction);
    this.el.classList.toggle('has-action', hasAction);

    if (hasAction && options?.actionLabel && options.onAction) {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'toast-action';
      actionBtn.textContent = options.actionLabel;
      const onAction = options.onAction;
      actionBtn.addEventListener('click', () => {
        this.hide();
        onAction();
      });
      this.el.replaceChildren(textEl, actionBtn);
    } else {
      this.el.replaceChildren(textEl);
    }

    this.el.hidden = false;
    this.el.classList.remove('is-visible');
    void this.el.offsetHeight;
    this.el.classList.add('is-visible');

    const duration = options?.durationMs ?? 3000;
    this.showTimer = window.setTimeout(() => {
      this.hide();
    }, duration);
  }
}
