# Routy 服装定制管理系统 — 开发策划方案
# Routy Custom Apparel Portal — Product & Technical Plan

**客户 / Client:** Routy 服装厂（服装定制生产）  
**部署 / Deploy:** Cloudflare（Workers + D1 + R2 + Turnstile）  
**文档版本 / Version:** v1.3 · 2026-12-06（新增**支付管理 / 手工支付登记**）  
**门户域名 / Domain:** `https://order.routy.vip`  
**通知邮箱 / Notify:** `info@routy.vip`  
**系统定位 / Positioning:** B2B 客户门户 + 工厂管理后台（样品 · 报价 · 大货订单 · **支付登记** · 收款 · 发货）

---

## 1. 项目背景与目标 / Background & Goals

### 中文
Routy 面向海外/批发客户做服装定制生产。当前沟通、报价、样品收款、发货信息分散在邮件与聊天工具中，难以追溯。本系统目标：

1. 让客户自助注册/登录并上传定制设计资料包  
2. 按件计算样品费（默认 $45 USD/件），支持 PayPal 在线支付，后台可手工改支付状态  
3. 工厂根据设计资料出具结构化报价单，客户可查看与导出  
4. **正式大批量（大货）订单**：客户自助下单（样品可选关联）；款式图片、颜色×尺码数量矩阵与批量填数；后台可代客建单并管理多期付款  
5. 后台可生成 PayPal 收款链接；页面同步展示银行收款账号（电汇备选）  
6. 后台独立维护发货单（快递单号、附件），可选关联样品单 / 大货单  
7. **支付管理**：管理员选择客户，手工登记支付记录（支付方式、收款人、款项说明、支付日期等）  

### English
Routy manufactures custom apparel for B2B buyers. The portal centralizes design intake, sample billing, quoting, bulk production orders, **admin payment ledgers** (method, payee, memo, paid date), PayPal collection, bank-transfer info, and shipping.

---

## 2. 用户角色 / Roles

| 角色 Role | 能力 Capabilities |
|-----------|-------------------|
| **访客 Guest** | 浏览公司简介、银行收款信息；注册账号 |
| **客户 Customer** | 登录；上传/管理设计资料包；提交样品需求；支付样品费；查看/导出报价；可选「接受报价」；**自助下大货订单**（可选关联样品；款式图+颜色尺码数量）；通过收款链接/分期付款；查看发货信息 |
| **工厂管理员 Admin** | 代客开户；代建样品单；改支付/报价状态；审阅设计包；创建/发布报价；代客创建大货订单；设置/修改订单金额与支付状态；配置多期付款（如 30%+70%）；**支付管理（选客户登记支付记录）**；生成 PayPal 收款链接；创建发货单；维护银行账号与汇率 |
| **超管 Super Admin（可选 Phase 2）** | 多管理员权限、操作审计日志 |

只做 **Customer + Admin** 两角色，降低复杂度。

---

## 3. 核心业务流程 / Core Flows

```
客户注册/登录（或后台代开户）@ order.routy.vip
        ↓
┌───────────────────────┬────────────────────────────────┐
│ 上传设计资料包         │  或：后台/客户直接建「纯样品单」 │
│ （可顺带生成样品单）    │  （不绑设计包，design_id 可空）  │
└───────────┬───────────┴────────────────┬───────────────┘
            ↓                            ↓
   样品订单（件数 × $45 USD 本位）
   → PayPal 支付（可选其他币种，按后台汇率兑自 USD）
   → 或后台手工改支付状态（电汇/免单等）
            ↓
   工厂创建报价单（不强制已付样品费）
   → 发布给客户 → 客户可「接受报价」（非必填）
   → 后台亦可直接改报价状态为 accepted 等
            ↓
   ┌─────────────────────────────────────────────────────────┐
   │ 正式大批量订单 Production Order（可与报价/样品并行）      │
   │ 客户自助 或 后台代建；样品关联【非必选】                 │
   │ 多款式：图片 + 颜色×尺码数量矩阵（支持批量填数）          │
   │ 多期付款：如一期 30% 定金 + 二期 70% 尾款                 │
   │ 管理员可改支付状态、各期金额；客户可分期支付               │
   └─────────────────────────────────────────────────────────┘
            ↓
   PayPal 收款链接 / 分期结账 / 银行电汇（info@routy.vip）
            ↓
   【支付管理】管理员选客户 → 登记支付记录
   （支付方式 · 收款人 · 款项说明 · 支付日期默认当天可改）
            ↓
   发货单（可选关联样品单 和/或 大货单）→ 客户可见物流
```

**业务规则锁定 / Locked rules**
1. 样品单 **允许不绑设计包**（`design_id` 可空）。  
2. 报价 **不必** 先付样品费；支付状态以后台为准，可随时手工更改。  
3. 样品费以 **USD 为本位**；PayPal 可收其他币种，按下单时锁定的汇率换算。  
4. 客户有「接受报价」按钮，**非强制**；后台可改报价状态。  
5. 域名 `order.routy.vip`；系统通知发往 / 发自 `info@routy.vip`。  
6. **大货订单可不关联样品**；关联样品为可选项。  
7. 大货订单支持 **多期付款**；管理员可改各期金额与支付状态。  
8. **支付管理**：仅管理员可登记；必须选择客户；支付日期 **默认当天**，允许修改。

---

## 4. 功能模块详述 / Modules

### 4.1 认证与账号 / Auth & Accounts

**客户侧**
- 邮箱 + 密码注册/登录；邮箱验证（建议开启）  
- 忘记密码重置  
- 公司资料：公司名、联系人、电话、国家/地区、收货地址、Tax ID / VAT（可选）

**管理侧**
- 代客户创建账号（邮箱 + 临时密码，强制首次改密）  
- 启用/停用账号  
- 重置密码  

**安全**
- Cloudflare Turnstile 防刷注册/登录  
- 密码哈希（Workers 内 bcrypt/argon2 或 WebCrypto + 盐）  
- Session：HttpOnly Cookie + 服务端会话表（D1）或 JWT + 短期 refresh  

### 4.2 设计资料包 / Design Packages

客户上传「一笔定制需求」的完整资料。建议字段如下（含你要求 + 工厂实务补充）：

| 字段 Field | 类型 | 说明 |
|------------|------|------|
| 款式名称 Style Name | text | 客户内部款号/名称 |
| 客户款号 Client Style No. | text | 便于对账 |
| 品类 Category | select | Tee / Hoodie / Dress / Outerwear / Other |
| 性别/人群 Gender | select | Men / Women / Unisex / Kids |
| 颜色 Color(s) | multi-text | 可多色；支持色卡号 Pantone |
| 尺码范围 Size Range | text/select | 如 XS–XL；可多选标准码 |
| 面料要求 Fabric | text | 成分、克重、手感、是否客供面料 |
| 是否需要样品 Need Sample | boolean | |
| 样品明细 Sample Lines | 子表 | 尺码、颜色、数量（每行一件样品计费） |
| 预计生产数量 Est. Production Qty | number | 大货意向数量 |
| 目标交期 Target Delivery | date | 可选 |
| 工艺要求 Tech Specs | text | 印花/绣花/水洗/特殊工艺 |
| 包装要求 Packaging | text | 吊牌、袋装、折叠等 |
| 参考链接 / 备注 Notes | text/url | |
| 设计附件 Attachments | files | 效果图、纸样、尺寸表、BOM、AI/PDF/ZIP |
| 关联样品订单 | optional | 提交后可选择是否自动生成样品单；亦可稍后单独建样品单 |

附件存 **R2**；元数据与表单存 **D1**。单文件建议上限 50–100MB，总包上限可配置。

### 4.3 样品订单与收费 / Sample Orders & Billing

**与设计包的关系（已确认）**
- 样品单 **可以独立存在**：`design_id` 可为空。  
- 也可在设计包提交后自动或手动关联设计包。  
- 客户侧与后台均可创建「纯样品单」。

**计价规则（USD 本位）**
- 单价默认 **$45 USD / 件样品**（后台可改全局单价）  
- 样品总件数 = Σ 各样品明细行的数量  
- `样品费合计_USD = 件数 × 单价_USD`（系统记账本位始终为 USD）  
- PayPal 结账可选其他币种：`应付外币 = 合计_USD × 汇率`（见下方汇率规则）

**汇率与多币种 / FX（已确认）**
- 后台维护汇率表（如 USD→EUR、USD→GBP、USD→CNY…），可手工更新；可选对接公开汇率 API 作参考价。  
- 客户支付页：展示 **USD 原价** + **所选币种应付金额** + **所用汇率与生效时间**。  
- **下单/创建 PayPal Order 时锁定汇率与外币金额**，避免支付途中汇率跳变导致对账差异。  
- D1 同时存：`amount_usd`、`pay_currency`、`fx_rate`、`amount_pay_currency`。  
- 收款链接同理：可按 USD 录入再选支付币种，或直接录外币（仍建议记一笔折合 USD 便于报表）。

**样品单状态**
`draft` → `awaiting_payment` → `paid` → `in_production` → `shipped` → `completed` / `cancelled`

**支付**
1. **PayPal Checkout（Orders API v2）**：按锁定后的币种与金额发起支付  
2. **Webhook** 确认支付成功后自动改 `paid`  
3. **后台手工改支付状态**：适用电汇到账、线下已收、免单/折扣等（**报价流程不依赖此状态**）

**管理能力**
- 为指定客户手动创建样品单（**可不绑设计包**，或关联已有设计包）  
- 改单价、币种/汇率、支付状态；内部备注（客户不可见）  
- 列表筛选：客户、支付状态、是否关联设计包、日期  

### 4.4 报价系统（重点设计）/ Quotation System

服装定制报价不能只给一个总价，建议采用 **「报价头 + 费用明细行 + 阶梯数量」** 结构，贴近工厂实际核价。

#### 报价单头部 Quote Header
- 报价单号 `Q-YYYYMMDD-xxxx`  
- 关联客户、关联设计资料包（可选）、关联样品订单（可选）  
- 币种（默认 USD）  
- 有效期（如 15/30 天）  
- 付款条款：定金比例（如 30%/50%）、尾款、账期  
- 交期说明：样品确认后 X 天大货  
- 贸易条款：EXW / FOB / DDP 等  
- 备注、内部成本备注（仅后台）  
- 状态：`draft` / `sent` / `accepted` / `rejected` / `expired` / `superseded`  
- **与样品费解耦（已确认）**：创建/发布报价 **不要求** 样品单已支付；后台随时可改支付状态，不影响报价流转。

#### 接受报价 / Accept Quote（已确认）
- 客户详情页提供 **「接受报价 / Accept Quote」** 按钮（及可选「暂不接受」）。  
- **非必填 / 非强制**：客户不点接受，报价仍可继续后续收款与生产沟通。  
- 客户点击接受 → 状态变为 `accepted`，记录时间与操作人；通知发至 `info@routy.vip`。  
- **后台可随时改报价状态**（如代客户接受、标为 rejected / expired / superseded）。  
- 接受后不自动扣款；大货定金仍走收款链接或银行电汇。

#### 费用明细行 Quote Line Items（可增删）

| 费用类型 Type | 说明 Example |
|---------------|--------------|
| 面料 Fabric | 按米/按件分摊 |
| 辅料 Trims | 拉链、纽扣、罗纹等 |
| 裁剪 Cutting | |
| 车缝 CM Sewing | 核心加工费 |
| 印绣花 Print / Embroidery | 按工艺次数 |
| 水洗/后整 Wash / Finish | |
| 包装 Packaging | |
| 样品费 Sample（若未另单收） | |
| 开版/纸样 Pattern / Tech pack | |
| 运费 Freight | 可选 |
| 其他 Other | |

每行字段建议：
- 描述 Description  
- 数量 Qty、单位 Unit（pcs / m / set）  
- 单价 Unit Price  
- 行小计  
- 是否计入阶梯价  

#### 阶梯报价 Quantity Tiers（强烈推荐）
同一款按大货数量给不同单价，例如：

| MOQ Qty | Unit Price (USD) |
|---------|------------------|
| 100–299 | 12.80 |
| 300–999 | 11.50 |
| 1000+   | 10.20 |

客户看到的「预估总价」= 所选阶梯单价 × 意向数量 + 一次性费用（开版、运费等）。

#### 报价操作
- 后台：可基于设计包生成草稿，亦可无设计包/无样品单直接建报价 → 填明细 → 预览 → **发布（sent）**  
- 客户：列表查看；详情页；可选 **接受报价**；**导出 PDF / Excel**  
- 修订：发布新版本，旧版标记 `superseded`，保留历史  
- 邮件：报价发布 / 客户接受时通知 `info@routy.vip`（Phase 3 可完善模板）

#### 导出
- PDF：公司抬头、Routy Logo、银行账号页脚、条款  
- Excel：明细行便于客户内部审批  

### 4.5 PayPal 收款链接 / Payment Links

用于 **大货定金/尾款/补款**，不局限于样品单。

**后台**
- 创建收款：金额（建议先录 USD 或直接录支付币种）、说明、关联客户、可选关联报价单号  
- 若录 USD + 选支付币种：按当时汇率换算并 **锁定** `fx_rate` 与外币金额  
- 调用 PayPal 创建 Checkout / Invoice；生成短链：`https://order.routy.vip/pay/{token}`  
- 支付状态：`pending` / `paid` / `expired` / `cancelled`；后台可手工改状态  
- Webhook 回写；到账通知可发 `info@routy.vip`  

**客户**
- 打开链接 → 确认币种与金额（含 USD 对照）→ 跳转 PayPal 完成支付

### 4.6 银行收款信息展示 / Bank Account Display

- 后台可编辑「收款银行账号」模块（多币种账户可多条）  
- 字段：开户名、银行名、账号、SWIFT/BIC、银行地址、币种、备注  
- 展示位置：报价详情页页脚、支付页、页脚全局「Payment Info」  
- 客户电汇后，后台在对应付款单上标记「银行已到账」  

### 4.7 发货单 / Shipments

**原则（按你的要求）**
- 发货单 **不强制** 绑定订单  
- **可选** 关联样品订单 和/或 **大货生产订单**  

**字段**
- 发货单号  
- 客户（必选，便于客户门户可见）  
- 可选关联样品订单、大货订单  
- 快递公司 Carrier（DHL / FedEx / UPS / SF / Other）  
- 快递单号 Tracking No.  
- 发货日期、发货内容摘要  
- 收件人/地址快照  
- 附件（面单 PDF、装箱单、报关资料）→ R2  
- 状态：`preparing` / `shipped` / `delivered` / `cancelled`  
- 内部备注  

客户门户：仅看到发给自己的发货单与物流号。

### 4.8 正式大批量订单 / Production（Bulk）Orders 【v1.2 新增】

面向确认报价后的 **正式大货生产下单**，与「样品单」「报价单」分离；可从报价转化，也可独立创建。

#### 目标 / Goals
- 客户自助提交大货生产需求（颜色、尺码、数量明细）  
- **样品非必选**：可关联已有样品单，也可不选直接下大货  
- 每款式支持 **图片上传**（效果图/确认图 → R2）  
- 颜色 × 尺码数量矩阵；支持 **批量填写数量**  
- 管理员可为指定客户代建订单，并维护 **订单金额、支付状态、多期付款**  

#### 客户下单流程 Customer flow
1. 进入「大货订单 / Production Orders」→ 新建  
2. （可选）选择关联样品订单；不选亦可继续  
3. （可选）关联已接受报价单，便于带入单价/条款  
4. 添加一个或多个 **款式 Style**：  
   - 款式名称 / 客户款号  
   - 上传款式图片（多图）  
   - 定义颜色列表、尺码列表  
   - 在 **颜色×尺码矩阵** 中填入数量；支持批量操作：  
     - 「整行同色填同一数量」  
     - 「整列同码填同一数量」  
     - 「全部单元格填同一数量」  
     - 「按尺码比例/比例尺码表快速填充」（可选增强）  
5. 填写交期期望、收货地址、包装/工艺备注  
6. 提交 → 状态 `submitted`；通知 `info@routy.vip`  

客户侧提交时 **可不强制填写金额**（金额通常由工厂/报价确定）；提交后由管理员确认订单总额与分期计划。若已关联报价，可预填建议总额供管理员确认。

#### 管理后台 Admin flow
- 为指定客户 **代建大货订单**（字段同客户侧，可跳过客户确认直接 `confirmed`）  
- 编辑订单生产信息：款式、矩阵数量、交期、内部备注  
- 设置订单 **应付总额**（USD 本位；可多币种展示，规则同样品/收款链接）  
- **支付状态**：订单级汇总 + 各分期明细（见下）  
- 可随时 **更改支付状态**、**更改支付金额**（含各期金额、已付金额）  
- 可生成对应分期的 PayPal 收款链接，或标记银行电汇已到账  

#### 多期付款 Installments（已确认需求）
默认模板可配置，例如：

| 期次 | 名称 | 比例 | 说明 |
|------|------|------|------|
| 1 | Deposit 定金 | 30% | 下单/开裁前 |
| 2 | Balance 尾款 | 70% | 出货前 |

规则：
- 一笔大货订单可有 **N 期**（≥1）；管理员可增删改期次、比例、固定金额  
- 比例合计应为 100%（若用固定金额则校验各期之和 = 订单总额）  
- 每期独立字段：`amount_usd`、`pay_currency`、`fx_rate`、`amount_pay`、`payment_status`、`due_date`、`paid_at`、`paypal_*` / 手工备注  
- 订单级支付汇总：  
  - `unpaid` — 尚未支付任何一期  
  - `partially_paid` — 已付部分期次  
  - `paid` — 全部期次已付清  
  - `overdue` — 存在逾期未付（可选，按 due_date 计算）  
- **管理员可覆盖**任意一期的金额与状态（电汇、减免、改比例等），须记操作人与原因  

客户门户：可见各期应付/已付；对 `awaiting_payment` 的期次可跳转 PayPal 或查看银行账号。

#### 订单状态 Order status
`draft` → `submitted` → `confirmed` → `in_production` → `ready_to_ship` → `shipped` → `completed` / `cancelled`

支付与生产状态解耦：可在未全款付清时进入生产（由管理员业务决定），系统不强制拦截，仅作提示。

#### 款式与数量明细数据形态
```
production_order
  └─ styles[]          # 一单多款
       ├─ images[]     # R2 附件
       ├─ colors[]     # e.g. Black, White, Navy
       ├─ sizes[]      # e.g. S, M, L, XL
       └─ qty_matrix[color][size] = number
```
`总件数 = Σ 矩阵单元格`；列表与导出展示合计件数。

#### 与现有模块关系
| 模块 | 关系 |
|------|------|
| 样品单 | **可选关联**；不强制先有样品或先付样品费 |
| 报价单 | 可选关联；接受报价后可「一键转大货订单」预填 |
| 收款链接 | 可挂到某一分期 `installment_id` |
| 发货单 | 可选关联大货订单 |

### 4.9 支付管理 / Payment Records 【v1.3 新增】

面向工厂跟单/财务在后台 **手工登记已到账款项**（电汇、PayPal、现金及其他线下收款），形成按客户可追溯的支付台账；与「PayPal 收款链接」「大货分期状态」互补，不替代在线支付流程。

#### 目标 / Goals
- 管理员 **选择客户（用户）** 后快速登记一笔支付  
- 记录支付方式、收款人、款项说明、支付日期等关键信息  
- 支持按客户 / 日期筛选与导出，便于对账与跟单沟通  

#### 管理后台流程 Admin flow
1. 进入「支付管理 / Payments」→ 新建  
2. **选择客户**（必选，下拉或搜索邮箱/公司名）  
3. 填写支付信息并保存  
4. 列表查看、编辑、作废（软删除或标记 `void`）；操作人写入审计字段  

#### 登记字段 Fields（已确认）

| 字段 Field | 必填 | 说明 |
|------------|------|------|
| **客户 Customer** | ✅ | 选择系统用户（客户账号） |
| **支付方式 Method** | ✅ | 如 `paypal` / `bank_wire` / `cash` / `other`（后台可配置枚举） |
| **收款人 Payee** | ✅ | 实际收款主体/账户名（如公司名、PayPal 商户名） |
| **款项说明 Description** | ✅ | 用途说明，如「样品费」「PO-20261206 定金 30%」「补差价」 |
| **支付日期 Paid date** | ✅ | **默认当天**；允许管理员改为实际到账日 |
| 金额 Amount | ✅ | 建议必填；币种默认 USD，可选手动填其他币种 |
| 可选关联 | — | 样品单 / 报价单 / 大货订单 / 分期 `installment_id`（便于回写业务单支付状态） |
| 内部备注 | — | 仅管理员可见 |
| 凭证附件 | — | 可选上传到账截图/水单 → R2（增强项） |

#### 与现有模块关系
| 模块 | 关系 |
|------|------|
| 样品单 / 大货分期 | 登记时可 **可选关联**；关联后可由管理员一键同步该业务单/期次为 `paid`（或仅留台账、手动改状态） |
| PayPal 收款链接 | 在线链接支付成功走 Webhook；本模块用于 **线下/手工** 到账登记 |
| 银行账号展示 | 客户按公开账号电汇后，管理员在此登记到账 |
| 客户门户 | 客户可只读查看 **与自己相关** 的支付记录（可选；首期可仅后台可见） |

#### 规则 Rules
1. 仅 **Admin** 可创建/编辑/作废支付记录。  
2. 必须选择客户；支付日期 UI 打开时预填 **当天（本地日历日）**，可改。  
3. 作废不物理删除，保留历史（`status = void` + 原因）。  
4. 若关联分期/样品并勾选「同步支付状态」，须记录操作人与原因。  

### 4.10 管理后台其他能力 / Admin Extras

- 仪表盘：待付款样品、待确认/部分付款大货单、待报价设计包、**本月已登记支付**、待发货  
- 客户列表与资料  
- 全局配置：样品单价（USD）、默认大货分期模板（如 30/70）、**支付方式枚举**、汇率表、公司信息、Logo、默认贸易条款、发件邮箱  
- 操作日志（建议 Phase 2）

---

## 5. 信息架构 / IA（页面）

**Base URL:** `https://order.routy.vip`

### 客户门户 Customer Portal
- `/login` `/register`  
- `/dashboard` — 概览  
- `/designs` — 设计资料包列表/新建/详情  
- `/samples` — 样品订单与支付（可无设计包新建；支付可选币种）  
- `/quotes` — 报价查看、可选接受、导出  
- `/orders` — **大货订单**列表/新建/详情（颜色尺码矩阵、分期付款）  
- `/pay/:token` — 收款链接落地页  
- `/shipments` — 我的发货  
- `/account` — 公司资料与改密  
- `/payment-info` — 银行账号  

### 管理后台 Admin
- `/admin/dashboard`  
- `/admin/customers` — 开户、停用  
- `/admin/designs`  
- `/admin/samples` — 代建（可不绑设计包）、改支付状态  
- `/admin/quotes` — 创建/发布/改状态（含代接受）  
- `/admin/orders` — 代建大货单、确认金额、分期计划、改支付状态  
- `/admin/payments` — **支付管理**：选客户登记支付（方式、收款人、款项说明、支付日期等）  
- `/admin/payment-links` — 创建 PayPal 收款（多币种；可挂分期）  
- `/admin/shipments` — 发货单（可关联大货单）  
- `/admin/settings` — 样品单价、默认分期模板、支付方式枚举、汇率、银行账号、公司信息、邮件

---

## 6. Cloudflare 技术架构 / Cloudflare Architecture

```
                    ┌─────────────────────────┐
                    │   Cloudflare DNS / CDN  │
                    └────────────┬────────────┘
                                 │
                    ┌────────────▼────────────┐
                    │  Workers (+ Static UI)  │
                    │  API + SSR/SPA 托管      │
                    └─┬──────┬──────┬───────┬─┘
                      │      │      │       │
                   ┌──▼──┐ ┌─▼──┐ ┌─▼──┐ ┌─▼────────┐
                   │ D1  │ │ R2 │ │ KV │ │ Turnstile│
                   │SQL  │ │文件│ │会话│ │ 人机验证  │
                   └─────┘ └────┘ └────┘ └──────────┘
                                 │
                    ┌────────────▼────────────┐
                    │  PayPal REST + Webhooks │
                    └─────────────────────────┘
```

| 组件 | 用途 |
|------|------|
| **Workers + Static Assets** | 前后端一体部署（推荐 React/Vue SPA + Hono/Workers API） |
| **D1** | 用户、设计包、样品、报价、大货订单与分期、**支付登记台账**、付款链接、发货等结构化数据 |
| **R2** | 设计附件、**大货款式图**、发货附件、导出 PDF 缓存 |
| **KV** | 会话、短链 token、配置缓存（可选） |
| **Turnstile** | 注册/登录防滥用 |
| **Queues（可选）** | 异步发邮件、生成 PDF |
| **Secrets** | PayPal Client ID/Secret、Webhook ID、发信 API Key |
| **DNS** | `order.routy.vip` → Workers 自定义域 |
| **Email** | 通知至 `info@routy.vip`；发信可用 Resend/Mailgun 等（From 建议 `noreply@routy.vip` 或 `info@routy.vip`） |

> 新项目建议 **Workers**，不再新开 Pages。

### 推荐技术栈 / Suggested Stack
- Frontend: React + TypeScript + Vite（或 vinext/Next on Workers）  
- Backend: Hono on Workers  
- ORM: Drizzle ORM → D1  
- Auth: 自建邮箱密码（或 Clerk/Auth.js 若可接受第三方）  
- PDF: `@react-pdf/renderer` 或服务端 HTML→PDF（可用 Queue + 外部服务）  
- PayPal: Server-side Orders / Invoicing API  

---

## 7. 数据模型（核心表）/ Data Model Sketch

- `users` — id, email, password_hash, role, company_*, status  
- `design_packages` — 字段见 4.2，customer_id，status  
- `design_attachments` — r2_key, filename, mime, size  
- `sample_orders` — customer_id, **design_id NULL 允许**, unit_price_usd, qty, amount_usd, pay_currency, fx_rate, amount_pay_currency, payment_status, paypal_order_id  
- `sample_order_lines` — size, color, qty  
- `quotes` — header；status；accepted_at / accepted_by（客户或 admin）；**不依赖样品支付状态**  
- `quote_lines` — type, desc, qty, unit, price  
- `quote_tiers` — min_qty, max_qty, unit_price  
- `payment_links` — amount_usd?, amount, currency, fx_rate?, token, paypal_*, status, quote_id?, production_order_id?, installment_id?  
- `payment_records` — **【v1.3】** customer_id, method, payee, description, amount, currency, **paid_at**（支付日期，默认当天可改）, sample_order_id?, quote_id?, production_order_id?, installment_id?, status(`recorded`/`void`), internal_note, created_by, created_at, updated_at  
- `payment_record_attachments` —（可选）r2_key, filename, mime, size  
- `fx_rates` — base=`USD`, quote_currency, rate, updated_at, updated_by  
- `production_orders` — customer_id, sample_order_id?, quote_id?, order_no, status, payment_status, total_amount_usd, currency, notes, ship_to, target_delivery, created_by  
- `production_order_styles` — order_id, style_name, client_style_no, sort_order  
- `production_order_style_images` — style_id, r2_key, filename, mime, size  
- `production_order_qty_lines` — style_id, color, size, qty（矩阵展开存储）  
- `production_order_installments` — order_id, seq, label, percent?, amount_usd, pay_currency, fx_rate, amount_pay, payment_status, due_date, paid_at, paypal_*, internal_note  
- `shipments` — customer_id, carrier, tracking, status  
- `shipment_sample_links` — shipment_id, sample_order_id（多对多，可选）  
- `shipment_production_links` — shipment_id, production_order_id（多对多，可选）  
- `shipment_attachments`  
- `bank_accounts` — 展示用收款账户  
- `settings` — sample_unit_price_usd, **default_installment_template**（如 `[{"label":"Deposit","percent":30},{"label":"Balance","percent":70}]`）, portal_domain, notify_email=`info@routy.vip` 等  
- `audit_logs`（Phase 2）  

---

## 8. PayPal 集成要点 / PayPal Notes

1. **Sandbox → Live** 两套凭证，Workers Secrets 管理  
2. 样品费 **先算 USD**，再按锁定汇率生成支付币种金额；前端不可改价或改汇率  
3. PayPal Order 的 `currency_code` / `value` 必须与库中锁定的 `pay_currency` / `amount_pay_currency` 一致  
4. 收款链接：创建后金额与汇率锁定；过期可作废重建  
5. Webhook 验签；幂等处理；成功后通知 `info@routy.vip`  
6. 后台「手工已付」必须写操作人与原因；**不阻塞报价发布/接受**  
7. 确认 PayPal 商户账号已开通目标币种收款，避免下单失败  
8. **大货分期**：每一期可独立创建 PayPal Order；Webhook 回写对应 `installment_id`，并重算订单级 `payment_status`

---

## 9. 分期实施计划 / Phased Roadmap

### Phase 1 — MVP（约 4–6 周）【进行中/已部分落地】
- 绑定自定义域 `order.routy.vip`  
- 登录注册 + 后台代开户  
- 设计资料包上传 + **R2 附件**  
- **独立样品单**（可不绑设计包）+ USD 计价 $45 + **多币种汇率支付** + 后台改支付状态  
- 银行账号展示  
- 发货单（可选关联样品）+ R2 附件  
- 中/英界面切换  
- 基础管理后台  

### Phase 2 — 报价与收款链接（约 3–4 周）
- 完整报价（明细行 + 阶梯价）；**不强制样品已付**  
- 客户「接受报价」按钮（非强制）+ 后台改状态  
- PDF/Excel 导出  
- PayPal 收款链接（多币种）  

### Phase 3 — 正式大批量订单（约 3–5 周）【v1.2】
- 客户自助大货下单：可选关联样品；多款式图片；颜色×尺码矩阵 + **批量填数**  
- 管理员代建/编辑订单；设置总额与 **多期付款（默认 30%/70%）**  
- 管理员改各期金额与支付状态；订单级支付汇总  
- 分期对接 PayPal / 银行到账标记  
- 发货单可选关联大货订单  
- 报价「一键转大货」预填（可选）  

### Phase 3.5 — 支付管理（约 1–2 周）【v1.3】
- 后台「支付管理」：选择客户 → 登记支付记录  
- 字段：支付方式、收款人、款项说明、支付日期（**默认当天可改**）、金额/币种、支付凭证（上传图片附件，点击可预览图片）  
- 可选关联样品/大货分期并同步业务支付状态  
- 列表筛选（客户、方式、日期区间）；客户侧只读列表（可选）  

### Phase 4 — 体验与运营（约 2–3 周）
- 邮件通知至 `info@routy.vip`（新报价、大货下单、分期已付、支付登记、已发货）  
- 仪表盘统计（含大货部分付款、本月支付登记）  
- 操作审计、多管理员

---

## 10. 非功能需求 / Non-Functional

- HTTPS 全站；管理后台可加 IP 限制或 Cloudflare Access（可选）  
- 附件仅登录用户、按客户隔离访问（预签名 URL 短时效）  
- 备份：D1 定期导出；R2 版本控制可选开启  
- 合规：隐私政策、客户数据删除流程  
- 可用性：移动端可提交需求与支付  

---

## 11. 成功指标 / Success Metrics

- 客户自助提交设计包占比 > 70%  
- 样品费在线支付完成率  
- 报价从「收到设计」到「发出报价」平均时长下降  
- **大货订单自助提交占比**；分期回款按时率  
- 发货查询减少销售/跟单重复沟通次数  

---

## 12. 已确认决策 / Confirmed Decisions

| # | 议题 Topic | 决定 Decision |
|---|------------|---------------|
| 1 | 样品单与设计包 | **允许不绑设计包**；亦可关联 |
| 2 | 报价 vs 样品费 | **不必先付样品费**；后台可随时改支付状态 |
| 3 | PayPal 币种 | **支持多币种**；以 USD 样品费为本位，按锁定汇率兑换 |
| 4 | 接受报价 | 客户有「接受报价」按钮，**非必填**；后台可改状态 |
| 5 | 域名 | **`order.routy.vip`** |
| 6 | 邮件通知 | **`info@routy.vip`** |
| 7 | 大货 vs 样品 | 下大货时 **样品非必选**（可关联） |
| 8 | 大货下单 | 款式 **图片上传**；颜色×尺码数量；**支持批量填数** |
| 9 | 大货代建 | 管理员可为指定客户添加生产订单信息 |
| 10 | 大货付款 | 有支付状态；管理员可改状态与金额；**支持多期**（如 30%+70%） |
| 11 | 支付管理 | 管理员 **选择客户** 登记支付记录；含 **支付方式、收款人、款项说明**；**支付日期默认当天，可修改** |

### 仍可后续再定 / Still open (non-blocking)
- 发信服务商：Resend / Mailgun / 其他（From 地址与 SPF/DKIM）  
- Logo、品牌色、首页文案  
- 首期开放的支付币种列表（建议先 USD + EUR + GBP）  
- 客户提交大货时是否允许自填目标总价，还是仅管理员定价  
- 未付清定金是否允许进入 `in_production`（默认：管理员可强制推进）  
- 支付登记是否默认对客户门户只读可见，或仅后台可见  
- 登记时是否强制填写金额（建议强制）  

---

## 13. 总结 / Summary

门户部署于 **`order.routy.vip`（Cloudflare Workers）**：样品单可独立于设计包；费用以 **USD $45/件** 为本位，PayPal 可按锁定汇率收其他币种；报价与样品支付解耦；正式大批量订单支持可选关联样品、款式图与颜色尺码矩阵批量填数、管理员代建，以及多期付款（如 30% 定金 + 70% 尾款）；**支付管理**支持管理员选客户登记支付（方式、收款人、款项说明、支付日期默认当天可改）；收款链接 + 银行账号并行；通知汇总至 **`info@routy.vip`**。

Portal at **order.routy.vip**: unbound samples, FX PayPal, optional Accept Quote, bulk production orders with installments, plus **admin payment records** (select customer; method, payee, description, paid date defaulting to today), payment links, and bank info.
