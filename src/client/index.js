/* dsh-model-pools 浏览器端：模型菜单里的入口行与模型池选择面板。 */
window.__ModuleLoader__.load({
  id: 'dsh-model-pools',
  factory: function (require) {
    var React = require('react');
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var NS = 'model-pools';
    var RPC_PATH = '/dsh-model-pools/rpc';

    var zh = {
      'row.label': '模型接力',
      'row.loading': '读取中…',
      'row.off': '未启用',
      'row.exhausted': '已用尽',
      'row.unavailable': '状态不可用',
      'pane.title': '模型接力',
      'pane.hint': '选择后，当前会话优先使用池内第一个模型；连续失败 {count} 次后切换到下一个模型。出错轮次结束后，系统在同一会话另起一轮，尝试继续任务。',
      'pane.empty': '还没有模型池。点击“管理模型池”，从你的已配置模型中创建第一个池。',
      'pane.loading': '正在读取模型池…',
      'pane.loadFailed': '无法读取模型池：{message}',
      'pane.retry': '重试',
      'pane.current': '当前使用',
      'pane.active': '当前：{pool} · 第 {index}/{size} 个（{route}）',
      'pane.failed': '当前模型已连续失败 {failures} 次；再失败 {remaining} 次将切换。',
      'pane.lastFailed': '当前是最后一个模型，再失败 {remaining} 次接力将停止。',
      'pane.exhausted': '模型接力已停止。重新选择模型池后，可发送消息继续。',
      'pane.locked': '当前会话正在执行任务，暂时不能切换模型池。',
      'pane.switching': '正在启用…',
      'pane.clearing': '正在停用…',
      'pane.enabled': '已启用模型池“{name}”，优先使用 {route}。',
      'pane.cleared': '已停用自动切换；当前模型保持不变。',
      'pane.actionFailed': '操作失败：{message}',
      'pane.clear': '停用自动切换（保留当前模型）',
      'pane.note': '可在“管理模型池”中自定义模型与顺序；最后一个模型也达到失败阈值时，接力停止。手动切到池外模型会停用本会话的自动切换。',
      'pane.manage': '管理模型池',
      'pane.back': '返回模型池',
      'pane.managerTitle': '管理模型池',
      'pane.managerHint': '新建、编辑或删除模型池。保存后在列表中点击模型池，即可应用到当前会话。',
      'pane.newPool': '新建模型池',
      'pane.edit': '编辑',
      'pane.delete': '删除',
      'pane.confirmDelete': '确认删除',
      'pane.cancel': '取消',
      'pane.restoreDefaults': '恢复默认模型池',
      'pane.confirmRestore': '确认恢复默认',
      'pane.editNewTitle': '新建模型池',
      'pane.editTitle': '编辑模型池',
      'pane.editHint': '输入名称并勾选模型；已选模型可单独选择思考深度，从上到下依次作为备用，可按需调整顺序。',
      'pane.nameLabel': '模型池名称',
      'pane.namePlaceholder': '例如：我的编程模型池',
      'pane.selectedTitle': '已选模型（切换顺序，{count}/32）',
      'pane.selectedEmpty': '尚未选择模型，请从下方勾选。',
      'pane.effortShort': '深度',
      'pane.effortDefault': '默认',
      'pane.effortUnlisted': '未列出',
      'pane.effortAria': '思考深度：{model}',
      'pane.availableTitle': '可选模型',
      'pane.catalogLoading': '正在读取可用模型…',
      'pane.catalogFailed': '读取可用模型失败：{message}',
      'pane.catalogRetry': '重新读取',
      'pane.providerFailed': '未能读取 {name} 的模型：{message}',
      'pane.noModels': '当前没有可选的模型目录。',
      'pane.groupEmpty': '此分组暂无模型。',
      'pane.moveUp': '上移',
      'pane.moveDown': '下移',
      'pane.remove': '移除',
      'pane.upAria': '上移 {label}',
      'pane.downAria': '下移 {label}',
      'pane.removeAria': '移除 {label}',
      'pane.unlisted': '当前目录未找到',
      'pane.save': '保存',
      'pane.saving': '正在保存…',
      'pane.saved': '已保存模型池“{name}”。',
      'pane.savedHint': '如需立即按新顺序切换，请在模型池列表中点击它。',
      'pane.deleted': '已删除模型池“{name}”。',
      'pane.restored': '已恢复默认模型池。',
      'pane.deleteConfirm': '再次点击“确认删除”将删除模型池“{name}”。',
      'pane.restoreConfirm': '再次点击“确认恢复默认”将清除自定义池，恢复插件配置里的池（未配置时为空）。',
      'pane.saveFailed': '保存失败：{message}',
      'pane.nameRequired': '请输入模型池名称。',
      'pane.entriesRequired': '请至少选择一个模型。',
      'pane.entriesLimit': '每个模型池最多选择 32 个模型。',
      'pane.lastPool': '至少保留一个模型池',
      'pane.deleteAria': '删除模型池 {name}',
      'pane.editAria': '编辑模型池 {name}',
      'pane.deleting': '正在删除模型池…',
      'pane.resetting': '正在恢复默认模型池…',
      'chip.retry': '重试中',
      'chip.label': '模型池 {pool}，当前使用 {provider} 的模型，第 {index}/{size} 个',
      'chip.lastTitle': '连续失败 {failures} 次，再失败 {remaining} 次接力将停止',
      'chip.exhaustedText': '已停止',
      'chip.activeTitle': '模型池 {pool} · 当前 {index}/{size}：{route}',
      'chip.failingTitle': '连续失败 {failures} 次，再失败 {remaining} 次将切换',
      'chip.exhaustedTitle': '模型接力已停止；请在模型菜单中重新选择模型池，然后发送消息继续',
    };

    var en = {
      'row.label': 'Model Relay',
      'row.loading': 'Loading…',
      'row.off': 'Off',
      'row.exhausted': 'Exhausted',
      'row.unavailable': 'Unavailable',
      'pane.title': 'Model Relay',
      'pane.hint': 'The session prefers the first model in the selected pool. After {count} consecutive failures it switches to the next model. The failed turn ends, then the same session starts another turn to try to continue.',
      'pane.empty': 'No model pools yet. Open Manage model pools to create one from your configured models.',
      'pane.loading': 'Loading model pools…',
      'pane.loadFailed': 'Could not load model pools: {message}',
      'pane.retry': 'Retry',
      'pane.current': 'In use',
      'pane.active': 'Active: {pool} · {index}/{size} ({route})',
      'pane.failed': 'The current model has failed {failures} consecutive times; {remaining} more will trigger a switch.',
      'pane.lastFailed': 'This is the last model. Relay will stop after {remaining} more failures.',
      'pane.exhausted': 'Model relay has stopped. Select a model pool again, then send a message to continue.',
      'pane.locked': 'This session is running a task; model pools cannot be changed right now.',
      'pane.switching': 'Enabling…',
      'pane.clearing': 'Disabling…',
      'pane.enabled': 'Pool “{name}” enabled; starting with {route}.',
      'pane.cleared': 'Automatic failover disabled; the current model is unchanged.',
      'pane.actionFailed': 'Action failed: {message}',
      'pane.clear': 'Disable failover (keep current model)',
      'pane.note': 'Use “Manage model pools” to customize models and order. Relay stops if the last model reaches the failure limit. Selecting a model outside the pool disables automatic switching for this session.',
      'pane.manage': 'Manage model pools',
      'pane.back': 'Back to pools',
      'pane.managerTitle': 'Manage model pools',
      'pane.managerHint': 'Create, edit or delete pools. After saving, click a pool in the list to apply it to this session.',
      'pane.newPool': 'New model pool',
      'pane.edit': 'Edit',
      'pane.delete': 'Delete',
      'pane.confirmDelete': 'Confirm delete',
      'pane.cancel': 'Cancel',
      'pane.restoreDefaults': 'Restore default pools',
      'pane.confirmRestore': 'Confirm restore',
      'pane.editNewTitle': 'New model pool',
      'pane.editTitle': 'Edit model pool',
      'pane.editHint': 'Enter a name and check models. Each selected model can set its own reasoning depth; they are tried from top to bottom and can be reordered.',
      'pane.nameLabel': 'Pool name',
      'pane.namePlaceholder': 'e.g. My coding models',
      'pane.selectedTitle': 'Selected models (failover order, {count}/32)',
      'pane.selectedEmpty': 'No models selected yet. Check models below.',
      'pane.effortShort': 'Depth',
      'pane.effortDefault': 'Default',
      'pane.effortUnlisted': 'unlisted',
      'pane.effortAria': 'Reasoning depth for {model}',
      'pane.availableTitle': 'Available models',
      'pane.catalogLoading': 'Loading available models…',
      'pane.catalogFailed': 'Could not load available models: {message}',
      'pane.catalogRetry': 'Load again',
      'pane.providerFailed': 'Could not load models from {name}: {message}',
      'pane.noModels': 'No model catalog is available right now.',
      'pane.groupEmpty': 'No models in this group.',
      'pane.moveUp': 'Up',
      'pane.moveDown': 'Down',
      'pane.remove': 'Remove',
      'pane.upAria': 'Move {label} up',
      'pane.downAria': 'Move {label} down',
      'pane.removeAria': 'Remove {label}',
      'pane.unlisted': 'not in current catalog',
      'pane.save': 'Save',
      'pane.saving': 'Saving…',
      'pane.saved': 'Saved pool “{name}”.',
      'pane.savedHint': 'To apply the new order immediately, click the pool in the pool list.',
      'pane.deleted': 'Deleted pool “{name}”.',
      'pane.restored': 'Default model pools restored.',
      'pane.deleteConfirm': 'Click “Confirm delete” again to delete “{name}”.',
      'pane.restoreConfirm': 'Click “Confirm restore” again to clear custom pools and restore the plugin configuration (empty if no pools were configured).',
      'pane.saveFailed': 'Save failed: {message}',
      'pane.nameRequired': 'Enter a pool name.',
      'pane.entriesRequired': 'Select at least one model.',
      'pane.entriesLimit': 'A pool can contain at most 32 models.',
      'pane.lastPool': 'At least one model pool must remain.',
      'pane.deleteAria': 'Delete pool {name}',
      'pane.editAria': 'Edit pool {name}',
      'pane.deleting': 'Deleting model pool…',
      'pane.resetting': 'Restoring default pools…',
      'chip.retry': 'Retrying',
      'chip.label': 'Model pool {pool}, using a {provider} model, {index} of {size}',
      'chip.lastTitle': '{failures} consecutive failures; relay will stop after {remaining} more',
      'chip.exhaustedText': 'Stopped',
      'chip.activeTitle': 'Model pool {pool} · active {index}/{size}: {route}',
      'chip.failingTitle': '{failures} consecutive failures; {remaining} more will switch',
      'chip.exhaustedTitle': 'Model relay stopped; choose a model pool again in the model menu, then send a message to continue',
    };

    var CSS = [
      '.dmp-summary{display:flex;align-items:center;gap:6px;box-sizing:border-box;width:100%;height:34px;padding:0 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;font-weight:400;line-height:20px;text-align:start;cursor:pointer}',
      '.dmp-summary:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.dmp-summary-label{flex:0 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}',
      '.dmp-summary-state{flex:1 2 44px;min-width:0;text-align:end;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dmp-chevron{flex:none;width:12px;height:12px;color:var(--dsw-alias-label-tertiary)}',
      '@media (hover:hover){.dmp-summary:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      // 模型菜单的详情插槽已由宿主包在可滚动容器里；这里再限高滚动会叠出第二条滚动条。
      '.dmp-pane{display:flex;flex-direction:column;gap:4px;min-width:0}',
      '.dmp-head{padding:4px 8px 2px;display:flex;flex-direction:column;gap:2px}',
      '.dmp-title{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:20px}',
      '.dmp-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-active{display:flex;flex-direction:column;gap:2px;margin:2px 0;padding:6px 8px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-active-warn{color:var(--dsw-alias-label-primary);font-weight:500}',
      '.dmp-active-bad{color:var(--dsw-alias-label-primary);font-weight:500}',
      '.dmp-error{padding:6px 8px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-notice{padding:6px 8px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-list{display:flex;flex-direction:column;gap:2px}',
      '.dmp-pool{display:flex;flex-direction:column;gap:4px;box-sizing:border-box;width:100%;padding:7px 8px;border:1px solid transparent;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:20px;text-align:start;cursor:pointer}',
      '.dmp-pool[aria-checked="true"]{border-color:var(--dsw-alias-border-selected);background:var(--dsw-alias-interactive-bg-active)}',
      '.dmp-pool:disabled{opacity:.55;cursor:default}',
      '.dmp-pool:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '@media (hover:hover){.dmp-pool:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dmp-pool-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.dmp-pool-name{font-weight:500;min-width:0;overflow-wrap:anywhere}',
      '.dmp-badge{flex:none;padding:0 6px;border:1px solid var(--dsw-alias-border-selected);border-radius:999px;background:var(--dsw-alias-interactive-bg-active);color:var(--dsw-alias-label-primary);font-size:11px;line-height:16px}',
      '.dmp-pool-desc{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-order{display:flex;flex-direction:column;gap:1px;width:100%}',
      '.dmp-order-row{display:flex;align-items:baseline;gap:6px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:17px}',
      '.dmp-order-index{flex:none;min-width:10px;font-variant-numeric:tabular-nums}',
      '.dmp-order-route{min-width:0;overflow-wrap:anywhere;font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Consolas,monospace)}',
      '.dmp-order-row[data-target="true"]{color:var(--dsw-alias-label-primary)}',
      '.dmp-clear{box-sizing:border-box;width:100%;margin-top:0;padding:6px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;text-align:center;cursor:pointer}',
      '.dmp-clear:disabled{opacity:.5;cursor:default}',
      '.dmp-clear:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '@media (hover:hover){.dmp-clear:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dmp-foot{padding:0 8px 2px}',
      '.dmp-text-button{align-self:flex-start;padding:0;border:0;background:transparent;color:var(--dsw-alias-link);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.dmp-text-button:disabled{opacity:.5;cursor:default}',
      '.dmp-text-button:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.dmp-pool-icon{display:block;flex:none;width:16px;height:16px}',
      '.dmp-pool-icon-active{fill:var(--dsw-alias-state-business-primary)}',
      '.dmp-pool-icon-line{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}',
      '.dmp-chip{display:inline-flex;align-items:center;gap:4px;flex:0 1 auto;min-width:0;max-width:340px;height:28px;padding:0 3px;box-sizing:border-box;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;white-space:nowrap;user-select:none}',
      '.dmp-chip-text{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}',
      '.dmp-chip-sep{flex:none;color:var(--dsw-alias-label-tertiary)}',
      '.dmp-chip-provider{flex:0 1 auto;min-width:0;max-width:160px;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-secondary)}',
      '.dmp-chip-index{flex:none;font-variant-numeric:tabular-nums}',
      '.dmp-chip-state{flex:none}',
      '.dmp-chip[data-state="warn"] .dmp-chip-state{color:var(--dsw-alias-state-warn-primary)}',
      '.dmp-chip[data-state="error"] .dmp-chip-state{color:var(--dsw-alias-state-error-primary)}',
      '.dmp-btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:28px;padding:3px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.dmp-btn:disabled{opacity:.5;cursor:default}',
      '.dmp-btn:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '@media (hover:hover){.dmp-btn:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dmp-btn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}',
      '@media (hover:hover){.dmp-btn-primary:not(:disabled):hover{background:var(--dsw-alias-button-primary-hover)}}',
      '.dmp-btn-danger{border-color:var(--dsw-alias-state-error-primary)}',
      '.dmp-card{display:flex;flex-direction:column;gap:5px;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent}',
      '.dmp-card-head{display:flex;align-items:center;gap:6px;min-width:0}',
      '.dmp-card-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.dmp-manage-actions{display:flex;flex-wrap:wrap;gap:6px;padding:2px 0}',
      '.dmp-field{display:flex;flex-direction:column;gap:4px;padding:2px 0}',
      '.dmp-field-label{color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500;line-height:18px}',
      '.dmp-input{box-sizing:border-box;width:100%;height:30px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:20px}',
      '.dmp-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:1}',
      '.dmp-input:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.dmp-input:disabled{opacity:.6}',
      '.dmp-section{display:flex;flex-direction:column;gap:3px;padding:2px 0}',
      '.dmp-section-title{margin:0;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-selected{display:flex;flex-direction:column;gap:3px}',
      '.dmp-selected-row{display:flex;align-items:flex-start;gap:4px;min-width:0;padding:3px 4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover)}',
      '.dmp-selected-index{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:20px;font-variant-numeric:tabular-nums}',
      '.dmp-selected-info{flex:1;min-width:0;display:flex;flex-direction:column}',
      '.dmp-selected-name{color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;overflow-wrap:anywhere}',
      '.dmp-selected-actions{flex:none;display:flex;gap:2px}',
      '.dmp-effort{display:flex;align-items:center;gap:4px;min-width:0;margin-top:2px}',
      '.dmp-effort-label{flex:none;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
      '.dmp-select{box-sizing:border-box;min-width:0;max-width:100%;height:22px;padding:0 4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:11px;line-height:16px;cursor:pointer}',
      '.dmp-select:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.dmp-select:disabled{opacity:.55;cursor:default}',
      '.dmp-icon-btn{flex:none;min-width:22px;height:22px;padding:0 4px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:11px;line-height:16px;cursor:pointer}',
      '.dmp-icon-btn:disabled{opacity:.4;cursor:default}',
      '.dmp-icon-btn:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '@media (hover:hover){.dmp-icon-btn:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dmp-model-group{display:flex;flex-direction:column;gap:1px;padding:2px 0}',
      '.dmp-model-group-title{margin:0;padding:2px 4px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600;line-height:16px;overflow-wrap:anywhere}',
      '.dmp-model-row{display:flex;align-items:flex-start;gap:6px;padding:4px;border-radius:var(--dsw-radius-md);cursor:pointer}',
      '@media (hover:hover){.dmp-model-row:hover{background:var(--dsw-alias-interactive-bg-hover)}}',
      '.dmp-model-row input{flex:none;margin:2px 0 0;accent-color:var(--dsw-alias-state-business-primary)}',
      '.dmp-model-main{flex:1;min-width:0;display:flex;flex-direction:column}',
      '.dmp-model-name{color:var(--dsw-alias-label-primary);font-size:12px;line-height:17px;overflow-wrap:anywhere}',
      '.dmp-model-id{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:15px;overflow-wrap:anywhere;font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Consolas,monospace)}',
      '.dmp-model-badge{flex:none;padding:0 5px;border:1px solid var(--dsw-alias-border-selected);border-radius:999px;color:var(--dsw-alias-label-primary);font-size:10px;line-height:15px}',
      '.dmp-inline-hint{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.dmp-editor-actions{display:flex;flex-wrap:wrap;gap:6px;padding:4px 0 2px}',
      '.dmp-warn{padding:5px 8px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-primary);font-size:11px;line-height:16px;overflow-wrap:anywhere}',
    ].join('\n');

    function errorText(error) {
      if (error instanceof Error && error.message) return error.message;
      if (error && typeof error.message === 'string' && error.message) return error.message;
      return String(error);
    }

    function rpc(method, payload) {
      return fetch(RPC_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ method: method }, payload)),
      }).then(function (response) {
        return response.json().catch(function () { return null; }).then(function (data) {
          if (!response.ok || !data || data.ok !== true) {
            var message = data && data.error && data.error.message
              ? data.error.message
              : 'HTTP ' + response.status;
            throw new Error(message);
          }
          return data.result;
        });
      });
    }

    function routeKey(entry) {
      return entry.provider + '|' + entry.model;
    }

    function routeText(entry) {
      return entry.provider + '/' + entry.model;
    }

    function findCatalogModel(catalog, entry) {
      if (!catalog || !Array.isArray(catalog.groups)) return null;
      for (var groupIndex = 0; groupIndex < catalog.groups.length; groupIndex += 1) {
        var group = catalog.groups[groupIndex];
        var models = group && Array.isArray(group.models) ? group.models : [];
        for (var modelIndex = 0; modelIndex < models.length; modelIndex += 1) {
          var model = models[modelIndex];
          if (model && model.provider === entry.provider && model.model === entry.model) return model;
        }
      }
      return null;
    }

    function copyPoolEntry(entry) {
      var copy = { provider: entry.provider, model: entry.model };
      if (entry.reasoningEffort) copy.reasoningEffort = entry.reasoningEffort;
      return copy;
    }

    function formatRoute(route, reasoningEffort) {
      return reasoningEffort ? route + ' · ' + reasoningEffort : route;
    }

    var useRef = React.useRef || function useRefFallback(initial) {
      return { current: initial === undefined ? null : initial };
    };

    function selectionKey(projection) {
      if (!projection) return '';
      var next = projection.next || {};
      var last = projection.lastUsed || {};
      return [next.provider, next.model, next.reasoningEffort, last.provider, last.model, last.reasoningEffort]
        .map(function (value) { return value == null ? '' : String(value); })
        .join('|');
    }

    function PoolIcon() {
      // 三条按序排列的模型，顶条实心表示当前使用；右侧箭头表示失败后向下一个接力。
      return h('svg', {
        className: 'dmp-pool-icon', viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': 'true', focusable: 'false',
      },
      h('rect', { className: 'dmp-pool-icon-active', x: 2.5, y: 3, width: 12.5, height: 4.6, rx: 2.3 }),
      h('rect', { className: 'dmp-pool-icon-line', x: 2.5, y: 9.7, width: 12.5, height: 4.6, rx: 2.3 }),
      h('rect', { className: 'dmp-pool-icon-line', x: 2.5, y: 16.4, width: 12.5, height: 4.6, rx: 2.3 }),
      h('path', { className: 'dmp-pool-icon-line', d: 'M19.3 5.3v11.4' }),
      h('path', { className: 'dmp-pool-icon-line', d: 'M16.8 14.3 19.3 16.8 21.8 14.3' }));
    }

    function Chevron() {
      return h('svg', {
        className: 'dmp-chevron',
        viewBox: '0 0 12 12',
        'aria-hidden': 'true',
        focusable: 'false',
      }, h('path', {
        d: 'M4.2 2.4 7.8 6l-3.6 3.6',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: '1.4',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }));
    }

    function PoolMenuRow(props) {
      var t = props.t;
      var projection = props.useProjection('modelSelection');
      var initial = useState(null);
      var state = initial[0];
      var setState = initial[1];
      var failureHook = useState('');
      var failure = failureHook[0];
      var setFailure = failureHook[1];
      var refresh = selectionKey(projection);
      useEffect(function () {
        var alive = true;
        rpc('state', { sessionId: props.sessionId }).then(function (result) {
          if (!alive) return;
          setState(result);
          setFailure('');
        }, function (error) {
          if (!alive) return;
          setState(null);
          setFailure(errorText(error));
        });
        return function () { alive = false; };
      }, [props.sessionId, refresh]);
      var binding = state ? state.binding : null;
      var summary = !state
        ? t(failure ? 'row.unavailable' : 'row.loading')
        : binding
        ? binding.poolName + ' · ' + (binding.exhausted ? t('row.exhausted') : (binding.index + 1) + '/' + binding.poolSize)
        : t('row.off');
      // 与宿主“推理等级”“智能体团队协作”行一致：入口行不带图标，图标只在激活后的输入框状态里出现。
      return h('button', {
        type: 'button',
        role: 'menuitem',
        className: 'dmp-summary',
        'data-model-menu-pane': 'model-pools',
        'aria-haspopup': 'menu',
        title: failure || summary,
        onClick: function () {
          props.openPane({ key: 'model-pools', title: t('row.label') });
        },
      },
      h('span', { className: 'dmp-summary-label' }, t('row.label')),
      h('span', { className: 'dmp-summary-state' }, summary),
      h(Chevron));
    }

    function PoolPane(props) {
      var t = props.t;
      var projection = props.useProjection('modelSelection');
      var refresh = selectionKey(projection);
      var stateHook = useState(null);
      var state = stateHook[0];
      var setState = stateHook[1];
      var loadingHook = useState(true);
      var loading = loadingHook[0];
      var setLoading = loadingHook[1];
      var errorHook = useState('');
      var error = errorHook[0];
      var setError = errorHook[1];
      var noticeHook = useState('');
      var notice = noticeHook[0];
      var setNotice = noticeHook[1];
      var busyHook = useState('');
      var busy = busyHook[0];
      var setBusy = busyHook[1];
      var reloadTickHook = useState(0);
      var reloadTick = reloadTickHook[0];
      var setReloadTick = reloadTickHook[1];
      var viewHook = useState('select');
      var view = viewHook[0];
      var setView = viewHook[1];
      var editingHook = useState(null);
      var editing = editingHook[0];
      var setEditing = editingHook[1];
      var catalogHook = useState(null);
      var catalog = catalogHook[0];
      var setCatalog = catalogHook[1];
      var catalogLoadingHook = useState(false);
      var catalogLoading = catalogLoadingHook[0];
      var setCatalogLoading = catalogLoadingHook[1];
      var catalogErrorHook = useState('');
      var catalogError = catalogErrorHook[0];
      var setCatalogError = catalogErrorHook[1];
      var confirmDeleteHook = useState('');
      var confirmDelete = confirmDeleteHook[0];
      var setConfirmDelete = confirmDeleteHook[1];
      var confirmRestoreHook = useState(false);
      var confirmRestore = confirmRestoreHook[0];
      var setConfirmRestore = confirmRestoreHook[1];
      var catalogRequest = useRef(0);

      useEffect(function () {
        var alive = true;
        setLoading(true);
        rpc('state', { sessionId: props.sessionId }).then(function (result) {
          if (!alive) return;
          setState(result);
          setError('');
        }, function (failure) {
          if (!alive) return;
          setError(t('pane.loadFailed', { message: errorText(failure) }));
        }).then(function () {
          if (alive) setLoading(false);
        });
        return function () { alive = false; };
      }, [props.sessionId, refresh, reloadTick]);

      function act(method, payload, onSuccess) {
        if (busy) return;
        setBusy(method);
        setError('');
        setNotice('');
        rpc(method, Object.assign({ sessionId: props.sessionId }, payload)).then(function (result) {
          setState(result);
          setNotice(onSuccess(result));
        }, function (failure) {
          setError(t('pane.actionFailed', { message: errorText(failure) }));
        }).then(function () {
          setBusy('');
        });
      }

      function choose(poolId) {
        act('selectPool', { poolId: poolId }, function (result) {
          var name = result.binding ? result.binding.poolName : poolId;
          var route = result.binding && result.binding.current
            ? formatRoute(result.binding.current.label, result.binding.current.reasoningEffort)
            : poolId;
          return t('pane.enabled', { name: name, route: route });
        });
      }

      function clear() {
        act('clearPool', {}, function () { return t('pane.cleared'); });
      }

      function openManage() {
        if (busy) return;
        setView('manage');
        setError('');
        setNotice('');
        setConfirmDelete('');
        setConfirmRestore(false);
      }

      function backToSelect() {
        if (busy) return;
        catalogRequest.current += 1;
        setCatalogLoading(false);
        setEditing(null);
        setView('select');
        setError('');
        setNotice('');
        setConfirmDelete('');
        setConfirmRestore(false);
      }

      function loadCatalog() {
        var requestId = catalogRequest.current + 1;
        catalogRequest.current = requestId;
        setCatalogLoading(true);
        setCatalogError('');
        rpc('catalog', {}).then(function (result) {
          if (catalogRequest.current !== requestId) return;
          setCatalog({
            groups: result && Array.isArray(result.groups) ? result.groups : [],
            failures: result && Array.isArray(result.failures) ? result.failures : [],
          });
          setCatalogError('');
        }, function (failure) {
          if (catalogRequest.current !== requestId) return;
          setCatalogError(errorText(failure));
        }).then(function () {
          if (catalogRequest.current !== requestId) return;
          setCatalogLoading(false);
        });
      }

      function openEdit(pool) {
        if (busy) return;
        var entries = pool && Array.isArray(pool.entries) ? pool.entries.map(copyPoolEntry) : [];
        setEditing({
          id: pool ? pool.id : null,
          name: pool ? pool.name : '',
          description: pool ? pool.description : '',
          entries: entries,
        });
        setView('edit');
        setError('');
        setNotice('');
        setConfirmDelete('');
        setConfirmRestore(false);
        loadCatalog();
      }

      function backToManage() {
        if (busy) return;
        catalogRequest.current += 1;
        setCatalogLoading(false);
        setEditing(null);
        setView('manage');
        setError('');
        setNotice('');
        setConfirmDelete('');
        setConfirmRestore(false);
      }

      function editName(value) {
        if (!editing || busy) return;
        setEditing(Object.assign({}, editing, { name: value }));
        if (error) setError('');
      }

      function toggleModel(group, model, checked) {
        if (!editing || busy) return;
        var key = routeKey({ provider: group.provider, model: model.model });
        var entries = editing.entries;
        var exists = entries.some(function (entry) { return routeKey(entry) === key; });
        if (checked && !exists) {
          if (entries.length >= 32) {
            setError(t('pane.entriesLimit'));
            return;
          }
          setEditing(Object.assign({}, editing, {
            entries: entries.concat([{ provider: group.provider, model: model.model }]),
          }));
          if (error) setError('');
        } else if (!checked && exists) {
          setEditing(Object.assign({}, editing, {
            entries: entries.filter(function (entry) { return routeKey(entry) !== key; }),
          }));
          if (error) setError('');
        }
      }

      function moveEntry(index, delta) {
        if (!editing || busy) return;
        var target = index + delta;
        if (target < 0 || target >= editing.entries.length) return;
        var entries = editing.entries.slice();
        var moved = entries[index];
        entries[index] = entries[target];
        entries[target] = moved;
        setEditing(Object.assign({}, editing, { entries: entries }));
        if (error) setError('');
      }

      function removeEntry(index) {
        if (!editing || busy) return;
        setEditing(Object.assign({}, editing, {
          entries: editing.entries.filter(function (_entry, entryIndex) { return entryIndex !== index; }),
        }));
        if (error) setError('');
      }

      function setEntryEffort(index, value) {
        if (!editing || busy) return;
        var entries = editing.entries.map(function (entry, entryIndex) {
          if (entryIndex !== index) return entry;
          var next = copyPoolEntry(entry);
          if (value) next.reasoningEffort = value;
          else delete next.reasoningEffort;
          return next;
        });
        setEditing(Object.assign({}, editing, { entries: entries }));
        if (error) setError('');
      }

      function saveEditing() {
        if (!editing || busy) return;
        var name = (editing.name || '').trim();
        if (!name) {
          setError(t('pane.nameRequired'));
          return;
        }
        if (!Array.isArray(editing.entries) || editing.entries.length === 0) {
          setError(t('pane.entriesRequired'));
          return;
        }
        var pool = { name: name, entries: editing.entries.map(copyPoolEntry) };
        if (editing.id) pool.id = editing.id;
        if (editing.description) pool.description = editing.description;
        setBusy('savePool');
        setError('');
        setNotice('');
        rpc('savePool', { sessionId: props.sessionId, pool: pool }).then(function (result) {
          catalogRequest.current += 1;
          setCatalogLoading(false);
          setState(result);
          setBusy('');
          setEditing(null);
          setView('select');
          setNotice(t('pane.saved', { name: name }) + ' ' + t('pane.savedHint'));
        }, function (failure) {
          setBusy('');
          setError(t('pane.saveFailed', { message: errorText(failure) }));
        });
      }

      function deletePool(pool) {
        if (busy) return;
        setError('');
        if (confirmDelete !== pool.id) {
          setConfirmDelete(pool.id);
          setConfirmRestore(false);
          setNotice(t('pane.deleteConfirm', { name: pool.name }));
          return;
        }
        setBusy('deletePool');
        setNotice('');
        rpc('deletePool', { sessionId: props.sessionId, poolId: pool.id }).then(function (result) {
          setState(result);
          setBusy('');
          setConfirmDelete('');
          setNotice(t('pane.deleted', { name: pool.name }));
        }, function (failure) {
          setBusy('');
          setError(t('pane.actionFailed', { message: errorText(failure) }));
        });
      }

      function resetPools() {
        if (busy) return;
        setError('');
        if (!confirmRestore) {
          setConfirmRestore(true);
          setConfirmDelete('');
          setNotice(t('pane.restoreConfirm'));
          return;
        }
        setBusy('resetPools');
        setNotice('');
        rpc('resetPools', { sessionId: props.sessionId }).then(function (result) {
          setState(result);
          setBusy('');
          setConfirmRestore(false);
          setConfirmDelete('');
          setNotice(t('pane.restored'));
        }, function (failure) {
          setBusy('');
          setError(t('pane.actionFailed', { message: errorText(failure) }));
        });
      }

      function dismissDeleteConfirm() {
        setConfirmDelete('');
        setNotice('');
      }

      function dismissRestoreConfirm() {
        setConfirmRestore(false);
        setNotice('');
      }

      var binding = state && state.binding ? state.binding : null;
      var locked = props.locked === true || busy !== '';
      var children = [];
      var title = view === 'manage'
        ? t('pane.managerTitle')
        : view === 'edit'
          ? t(editing && editing.id ? 'pane.editTitle' : 'pane.editNewTitle')
          : t('pane.title');
      var hint = view === 'manage'
        ? t('pane.managerHint')
        : view === 'edit'
          ? t('pane.editHint')
          : t('pane.hint', { count: state ? state.failuresBeforeSwitch : 2 });

      children.push(h('div', { className: 'dmp-head', key: 'head' },
        h('h3', { className: 'dmp-title' }, title),
        h('p', { className: 'dmp-hint' }, hint)));

      if (loading && !state) {
        children.push(h('p', { className: 'dmp-hint', role: 'status', key: 'loading' }, t('pane.loading')));
      }
      if (error) {
        children.push(h('div', { className: 'dmp-error', role: 'alert', key: 'error' }, error));
      }
      if (notice) {
        children.push(h('div', { className: 'dmp-notice', role: 'status', key: 'notice' }, notice));
      }

      if (view === 'select') {
        if (props.locked === true) {
          children.push(h('p', { className: 'dmp-hint', key: 'locked' }, t('pane.locked')));
        }
        if ((busy === 'selectPool' || busy === 'clearPool') && !loading) {
          children.push(h('p', {
            className: 'dmp-hint',
            role: 'status',
            key: 'busy',
          }, t(busy === 'clearPool' ? 'pane.clearing' : 'pane.switching')));
        }
        if (binding) {
          var activeChildren = [
            h('span', { key: 'line' }, t('pane.active', {
              pool: binding.poolName,
              index: binding.index + 1,
              size: binding.poolSize,
              route: formatRoute(binding.current.label, binding.current.reasoningEffort),
            })),
          ];
          if (binding.exhausted && state) {
            activeChildren.push(h('span', { className: 'dmp-active-bad', key: 'exhausted' }, t('pane.exhausted')));
          } else if (state && binding.failures > 0) {
            var failureKey = binding.index + 1 === binding.poolSize ? 'pane.lastFailed' : 'pane.failed';
            activeChildren.push(h('span', { className: 'dmp-active-warn', key: 'failures' }, t(failureKey, {
              failures: binding.failures,
              remaining: Math.max(0, state.failuresBeforeSwitch - binding.failures),
            })));
          }
          children.push(h('div', { className: 'dmp-active', role: 'status', key: 'active' }, activeChildren));
        }
        if (state) {
          var list = state.pools.map(function (pool, poolIndex) {
            var active = Boolean(binding && binding.poolId === pool.id);
            var selectedIndex = active ? binding.index : -1;
            return h('button', {
              type: 'button',
              role: 'menuitemradio',
              'aria-checked': active,
              className: 'dmp-pool',
              key: pool.id,
              disabled: locked,
              autoFocus: !locked && poolIndex === 0,
              onClick: function () { choose(pool.id); },
            },
            h('span', { className: 'dmp-pool-head' },
              h('span', { className: 'dmp-pool-name' }, pool.name),
              active ? h('span', { className: 'dmp-badge' }, t('pane.current')) : null),
            pool.description ? h('span', { className: 'dmp-pool-desc' }, pool.description) : null,
            h('span', { className: 'dmp-order' }, pool.entries.map(function (entry, index) {
              return h('span', {
                className: 'dmp-order-row',
                'data-target': active && index === selectedIndex ? 'true' : 'false',
                key: entry.provider + '/' + entry.model,
              },
              h('span', { className: 'dmp-order-index' }, String(index + 1) + '.'),
              h('span', { className: 'dmp-order-route' }, formatRoute(entry.label, entry.reasoningEffort)));
            })));
          });
          if (list.length) {
            children.push(h('div', { className: 'dmp-list', key: 'list' }, list));
          } else {
            children.push(h('p', { className: 'dmp-hint', key: 'empty' }, t('pane.empty')));
          }
          children.push(h('button', {
            type: 'button',
            role: 'menuitem',
            className: 'dmp-clear',
            key: 'manage',
            disabled: busy !== '',
            onClick: openManage,
          }, t('pane.manage')));
          children.push(h('button', {
            type: 'button',
            role: 'menuitem',
            className: 'dmp-clear',
            key: 'clear',
            disabled: locked || !binding,
            onClick: clear,
          }, t('pane.clear')));
          children.push(h('div', { className: 'dmp-foot', key: 'foot' },
            h('p', { className: 'dmp-hint' }, t('pane.note'))));
        } else if (error && !loading) {
          children.push(h('button', {
            type: 'button',
            role: 'menuitem',
            className: 'dmp-text-button',
            key: 'retry',
            onClick: function () { setReloadTick(reloadTick + 1); },
          }, t('pane.retry')));
        }
      }

      if (view === 'manage' && state) {
        if (busy === 'deletePool' || busy === 'resetPools') {
          children.push(h('p', { className: 'dmp-inline-hint', role: 'status', key: 'manage-busy' },
            t(busy === 'deletePool' ? 'pane.deleting' : 'pane.resetting')));
        }
        children.push(h('div', { className: 'dmp-manage-actions', key: 'manage-back' },
          h('button', {
            type: 'button',
            className: 'dmp-text-button',
            disabled: busy !== '',
            onClick: backToSelect,
          }, t('pane.back'))));
        var cards = state.pools.map(function (pool, poolIndex) {
          var confirming = confirmDelete === pool.id;
          var canDelete = state.pools.length > 1 && busy === '';
          return h('div', { className: 'dmp-card', key: pool.id },
            h('div', { className: 'dmp-card-head' },
              h('span', { className: 'dmp-pool-name' }, pool.name)),
            pool.description ? h('span', { className: 'dmp-pool-desc' }, pool.description) : null,
            h('span', { className: 'dmp-order' }, pool.entries.map(function (entry, index) {
              return h('span', { className: 'dmp-order-row', key: entry.provider + '/' + entry.model },
                h('span', { className: 'dmp-order-index' }, String(index + 1) + '.'),
                h('span', { className: 'dmp-order-route' }, formatRoute(entry.label, entry.reasoningEffort)));
            })),
            h('div', { className: 'dmp-card-actions' },
              h('button', {
                type: 'button',
                className: 'dmp-btn',
                disabled: busy !== '',
                autoFocus: busy === '' && poolIndex === 0,
                'aria-label': t('pane.editAria', { name: pool.name }),
                onClick: function () { openEdit(pool); },
              }, t('pane.edit')),
              h('button', {
                type: 'button',
                className: 'dmp-btn' + (confirming ? ' dmp-btn-danger' : ''),
                disabled: !canDelete,
                title: state.pools.length <= 1 ? t('pane.lastPool') : undefined,
                'aria-label': confirming ? undefined : t('pane.deleteAria', { name: pool.name }),
                onClick: function () { deletePool(pool); },
              }, confirming ? t('pane.confirmDelete') : t('pane.delete')),
              confirming ? h('button', {
                type: 'button',
                className: 'dmp-btn',
                disabled: busy !== '',
                onClick: dismissDeleteConfirm,
              }, t('pane.cancel')) : null));
        });
        children.push(h('div', { className: 'dmp-list', key: 'manage-list' }, cards));
        children.push(h('div', { className: 'dmp-manage-actions', key: 'manage-create' },
          h('button', {
            type: 'button',
            className: 'dmp-btn dmp-btn-primary',
            disabled: busy !== '',
            onClick: function () { openEdit(null); },
          }, t('pane.newPool'))));
        if (state.customized) {
          var resetChildren = [
            h('button', {
              type: 'button',
              className: 'dmp-btn' + (confirmRestore ? ' dmp-btn-danger' : ''),
              disabled: busy !== '',
              key: 'defaults',
              onClick: resetPools,
            }, confirmRestore ? t('pane.confirmRestore') : t('pane.restoreDefaults')),
          ];
          if (confirmRestore) {
            resetChildren.push(h('button', {
              type: 'button',
              className: 'dmp-btn',
              disabled: busy !== '',
              key: 'cancel-reset',
              onClick: dismissRestoreConfirm,
            }, t('pane.cancel')));
          }
          children.push(h('div', { className: 'dmp-manage-actions', key: 'manage-reset' }, resetChildren));
        }
      }

      if (view === 'edit' && editing) {
        children.push(h('label', { className: 'dmp-field', key: 'name' },
          h('span', { className: 'dmp-field-label' }, t('pane.nameLabel')),
          h('input', {
            type: 'text',
            className: 'dmp-input',
            value: editing.name,
            maxLength: 80,
            placeholder: t('pane.namePlaceholder'),
            autoFocus: true,
            disabled: busy !== '',
            onChange: function (event) { editName(event.target.value); },
          })));

        var selectedRows = editing.entries.map(function (entry, index) {
          var info = findCatalogModel(catalog, entry);
          var label = info && info.name ? info.name : routeText(entry);
          var route = routeText(entry);
          var efforts = info && info.reasoning && Array.isArray(info.reasoning.efforts) ? info.reasoning.efforts : [];
          var effortOptions = [{ value: '', label: t('pane.effortDefault') }];
          var listedEfforts = {};
          efforts.forEach(function (effort) {
            if (!effort || typeof effort.id !== 'string' || !effort.id || listedEfforts[effort.id]) return;
            listedEfforts[effort.id] = true;
            effortOptions.push({ value: effort.id, label: effort.name || effort.id });
          });
          if (entry.reasoningEffort && !listedEfforts[entry.reasoningEffort]) {
            effortOptions.push({
              value: entry.reasoningEffort,
              label: entry.reasoningEffort + ' (' + t('pane.effortUnlisted') + ')',
            });
          }
          return h('div', { className: 'dmp-selected-row', key: routeKey(entry) },
            h('span', { className: 'dmp-selected-index' }, String(index + 1) + '.'),
            h('span', { className: 'dmp-selected-info' },
              h('span', { className: 'dmp-selected-name' }, label),
              h('span', { className: 'dmp-model-id' }, route + (info ? '' : ' · ' + t('pane.unlisted'))),
              effortOptions.length > 1 ? h('label', { className: 'dmp-effort' },
                h('span', { className: 'dmp-effort-label' }, t('pane.effortShort')),
                h('select', {
                  className: 'dmp-select dmp-effort-select',
                  value: entry.reasoningEffort || '',
                  disabled: busy !== '',
                  'aria-label': t('pane.effortAria', { model: label }),
                  title: t('pane.effortAria', { model: label }),
                  onChange: function (event) { setEntryEffort(index, event.target.value); },
                }, effortOptions.map(function (option) {
                  return h('option', { key: 'effort-' + option.value, value: option.value }, option.label);
                }))) : null),
            h('span', { className: 'dmp-selected-actions' },
              h('button', {
                type: 'button',
                className: 'dmp-icon-btn',
                disabled: busy !== '' || index === 0,
                title: t('pane.moveUp'),
                'aria-label': t('pane.upAria', { label: label }),
                onClick: function () { moveEntry(index, -1); },
              }, '↑'),
              h('button', {
                type: 'button',
                className: 'dmp-icon-btn',
                disabled: busy !== '' || index === editing.entries.length - 1,
                title: t('pane.moveDown'),
                'aria-label': t('pane.downAria', { label: label }),
                onClick: function () { moveEntry(index, 1); },
              }, '↓'),
              h('button', {
                type: 'button',
                className: 'dmp-icon-btn',
                disabled: busy !== '',
                title: t('pane.remove'),
                'aria-label': t('pane.removeAria', { label: label }),
                onClick: function () { removeEntry(index); },
              }, t('pane.remove'))));
        });
        children.push(h('div', { className: 'dmp-section', key: 'selected' },
          h('h4', { className: 'dmp-section-title' }, t('pane.selectedTitle', { count: editing.entries.length })),
          editing.entries.length === 0
            ? h('p', { className: 'dmp-inline-hint' }, t('pane.selectedEmpty'))
            : h('div', { className: 'dmp-selected' }, selectedRows)));

        children.push(h('div', { className: 'dmp-section', key: 'available' },
          h('h4', { className: 'dmp-section-title' }, t('pane.availableTitle'))));
        if (catalogLoading) {
          children.push(h('p', { className: 'dmp-inline-hint', role: 'status', key: 'catalog-loading' }, t('pane.catalogLoading')));
        }
        if (catalogError) {
          children.push(h('div', { className: 'dmp-error', role: 'alert', key: 'catalog-error' },
            t('pane.catalogFailed', { message: catalogError })));
          children.push(h('div', { className: 'dmp-editor-actions', key: 'catalog-retry' },
            h('button', {
              type: 'button',
              className: 'dmp-btn',
              disabled: catalogLoading,
              onClick: loadCatalog,
            }, catalogLoading ? t('pane.catalogLoading') : t('pane.catalogRetry'))));
        } else if (catalog) {
          if (Array.isArray(catalog.failures)) {
            catalog.failures.forEach(function (failure, failureIndex) {
              children.push(h('div', { className: 'dmp-warn', role: 'alert', key: 'failure-' + failureIndex + '-' + (failure.provider || '') },
                t('pane.providerFailed', {
                  name: failure.name || failure.provider || '',
                  message: failure.message || '',
                })));
            });
          }
          var groups = Array.isArray(catalog.groups) ? catalog.groups : [];
          groups.forEach(function (group) {
            var models = Array.isArray(group.models) ? group.models : [];
            var modelRows = models.map(function (model) {
              var key = routeKey({ provider: group.provider, model: model.model });
              var checked = editing.entries.some(function (entry) { return routeKey(entry) === key; });
              return h('label', {
                className: 'dmp-model-row',
                key: model.model,
                title: model.description || undefined,
              },
              h('input', {
                type: 'checkbox',
                checked: checked,
                disabled: busy !== '',
                onChange: function (event) { toggleModel(group, model, event.target.checked); },
              }),
              h('span', { className: 'dmp-model-main' },
                h('span', { className: 'dmp-model-name' }, model.name || model.model),
                h('span', { className: 'dmp-model-id' }, group.provider + '/' + model.model)),
              model.badge ? h('span', { className: 'dmp-model-badge' }, model.badge) : null);
            });
            children.push(h('div', { className: 'dmp-model-group', key: group.provider },
              h('h5', { className: 'dmp-model-group-title' }, group.name || group.provider),
              models.length === 0
                ? h('p', { className: 'dmp-inline-hint' }, t('pane.groupEmpty'))
                : modelRows));
          });
          if (groups.length === 0 && (!catalog.failures || catalog.failures.length === 0)) {
            children.push(h('p', { className: 'dmp-inline-hint', key: 'catalog-empty' }, t('pane.noModels')));
          }
        }
        children.push(h('div', { className: 'dmp-editor-actions', key: 'editor-actions' },
          h('button', {
            type: 'button',
            className: 'dmp-btn dmp-btn-primary',
            disabled: busy !== '',
            onClick: saveEditing,
          }, busy === 'savePool' ? t('pane.saving') : t('pane.save')),
          h('button', {
            type: 'button',
            className: 'dmp-btn',
            disabled: busy !== '',
            onClick: backToManage,
          }, t('pane.cancel'))));
      }

      return h('div', { className: 'dmp-pane', role: 'group', 'aria-label': title }, children);
    }

    function PoolStatusChip(props) {
      var t = props.t;
      var sessionId = props.sessionId || (props.session && props.session.sessionId) || '';
      var projection = typeof props.useProjection === 'function' ? props.useProjection('modelSelection') : null;
      var refresh = selectionKey(projection);
      var stateHook = useState(null);
      var snapshot = stateHook[0];
      var setSnapshot = stateHook[1];

      useEffect(function () {
        var alive = true;
        var inFlight = false;
        function load() {
          if (inFlight || (typeof document !== 'undefined' && document.hidden)) return;
          inFlight = true;
          rpc('state', { sessionId: sessionId }).then(function (result) {
            if (alive) setSnapshot({ sessionId: sessionId, result: result });
          }, function () {
            /* 状态提示是辅助展示；请求失败保留上一条状态，不覆盖主流程。 */
          }).then(function () { inFlight = false; });
        }
        load();
        var timer = setInterval(load, 2000);
        return function () {
          alive = false;
          clearInterval(timer);
        };
      }, [sessionId, refresh]);

      var state = snapshot && snapshot.sessionId === sessionId ? snapshot.result : null;
      var binding = state && state.binding ? state.binding : null;
      if (!binding) return null;

      var route = formatRoute(
        binding.current ? binding.current.label : binding.poolId,
        binding.current ? binding.current.reasoningEffort : '',
      );
      var exhausted = binding.exhausted === true;
      var warn = !exhausted && binding.failures > 0;
      var title = t('chip.activeTitle', {
        pool: binding.poolName,
        index: binding.index + 1,
        size: binding.poolSize,
        route: route,
      });
      if (exhausted) {
        title += ' · ' + t('chip.exhaustedTitle');
      } else if (warn) {
        title += ' · ' + t(binding.index + 1 === binding.poolSize ? 'chip.lastTitle' : 'chip.failingTitle', {
          failures: binding.failures,
          remaining: Math.max(0, state.failuresBeforeSwitch - binding.failures),
        });
      }
      // 模型名已由右侧模型选择器显示；这里依次说明池名、当前模型的提供商和它在池内的序号。
      var label = t('chip.label', {
        pool: binding.poolName,
        provider: binding.current.provider,
        index: binding.index + 1,
        size: binding.poolSize,
      });
      if (exhausted) label += '，' + t('chip.exhaustedText');
      else if (warn) label += '，' + t('chip.retry');
      return h('span', {
        className: 'dmp-chip',
        'data-state': exhausted ? 'error' : warn ? 'warn' : 'active',
        role: exhausted ? 'alert' : 'status',
        title: title,
        'aria-label': label,
      },
      h(PoolIcon),
      h('span', { className: 'dmp-chip-text' }, binding.poolName),
      h('span', { className: 'dmp-chip-sep', 'aria-hidden': 'true' }, '·'),
      h('span', { className: 'dmp-chip-provider' }, binding.current.provider),
      h('span', { className: 'dmp-chip-sep', 'aria-hidden': 'true' }, '·'),
      h('span', { className: 'dmp-chip-index' }, (binding.index + 1) + '/' + binding.poolSize),
      exhausted || warn ? h('span', { className: 'dmp-chip-state' }, t(exhausted ? 'chip.exhaustedText' : 'chip.retry')) : null);
    }

    return {
      inject: ['slots', 'locale'],
      apply: function (ctx) {
        ctx.effect(function () { return ctx.locale.register(NS, 'zh', zh); });
        ctx.effect(function () { return ctx.locale.register(NS, 'en', en); });
        ctx.effect(function () {
          var style = document.createElement('style');
          style.setAttribute('data-dsh-model-pools', '');
          style.textContent = CSS;
          document.head.appendChild(style);
          return function () { style.remove(); };
        });
        ctx.slots.inject('conversation.input.model.options', function () {
          return ctx.slots.register({
            name: 'conversation.input.model.options',
            id: NS,
            locale: NS,
          }, PoolMenuRow);
        });
        ctx.slots.inject('conversation.input.model.pane', function () {
          return ctx.slots.register({
            name: 'conversation.input.model.pane',
            key: NS,
            locale: NS,
          }, PoolPane);
        });
        ctx.slots.inject('conversation.input.right', function () {
          return ctx.slots.register({
            name: 'conversation.input.right',
            id: NS + '-status',
            order: 11,
            locale: NS,
            label: '模型池状态',
          }, PoolStatusChip);
        });
      },
    };
  },
});
