# sync.db：跨设备同步（只读）

开启同步后，AIPP 会在各业务库的触发器里记下变化（`aipp_scan_dirty`），然后通过 `sync.db` 维护的状态与服务端交换数据。本库只用于解释同步行为，任何表都不要写。

| 表 | 用途 |
|---|---|
| `sync_meta` | 同步元信息与迁移标记 |
| `sync_device` | 本机和已知设备 |
| `sync_outbox` | 等待上传的变更 |
| `sync_shadow` | 上次同步时的影子副本，用来计算差异 |
| `sync_cursor` | 拉取的游标 |
| `sync_dead_letter` | 多次应用失败的远端变更 |
| `sync_object_map`、`sync_object_alias`、`sync_natural_key`、`sync_identity_origin`、`sync_merge_redirect`、`sync_branch_route` | 本机 `id` 和跨设备稳定身份之间的映射与合并 |
| `sync_apply_receipt`、`sync_bootstrap_attempt`、`sync_scan_reference`、`sync_scan_retry` | 应用回执、首次同步、扫描重试 |
| `sync_secret_pending`、`sync_secret_server` | 端到端加密的秘密传递 |

可以回答的问题：
- **有多少待上传**：`SELECT count(*) FROM sync_outbox`
- **有没有失败的远端变更**：`SELECT count(*) FROM sync_dead_letter`

用户遇到同步问题时，引导到「设置 → 数据同步」查看状态。不要清空队列，也不要改映射表，那样会导致重复或数据丢失。
