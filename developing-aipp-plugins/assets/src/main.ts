// AIPP 脚本式插件入口骨架。
// - 不使用 import/export：构建后作为普通 <script> 注入宿主窗口。
// - 全部代码包在 IIFE 里：所有插件共享同一个全局作用域，顶层的 const/let/class
//   会和其他插件冲突，并且插件被重新加载时会报 “Identifier has already been declared”。
// - React 用宿主提供的 window.React，不要自己打包 React。
// - 需要 JSX 时把文件改名为 main.tsx，并同步修改 tsconfig.json 的 files。
(() => {
    const PLUGIN_CODE = "my-plugin"; // 必须等于 plugin.json 的 code 和插件目录名
    const ReactRuntime = (window as any).React as typeof import("react");
    const h = ReactRuntime.createElement;

    function SettingsPanel(props: { systemApi: SystemApi }) {
        const { Card, CardHeader, CardTitle, CardDescription, CardContent, Button } = props.systemApi.ui;
        const [count, setCount] = ReactRuntime.useState(0);
        return h(Card, null,
            h(CardHeader, null,
                h(CardTitle, null, "我的插件"),
                h(CardDescription, null, "这里是插件中心「设置」页里显示的界面。"),
            ),
            h(CardContent, null,
                h(Button, { variant: "outline", onClick: () => setCount(count + 1) }, `点击了 ${count} 次`),
            ),
        );
    }

    class MyPlugin implements AippPlugin {
        private systemApi: SystemApi | null = null;

        async onPluginLoad(systemApi: SystemApi) {
            this.systemApi = systemApi;
            // 在这里注册主题、Markdown 标签、hook、MCP 工具调用组件等。
        }

        renderView(viewId: string, _context?: Record<string, unknown>) {
            if (viewId !== "my-plugin-settings" || !this.systemApi) return null;
            return h(SettingsPanel, { systemApi: this.systemApi });
        }

        renderAction(actionId: string, context?: Record<string, unknown>) {
            if (actionId !== "my-plugin-action" || !this.systemApi) return null;
            const ctx = context as unknown as AippTitleActionContext;
            const api = this.systemApi;
            return h(api.ui.IconButton, {
                icon: h("span", { className: "text-xs" }, "AI"),
                title: "我的操作",
                onClick: () => api.toast.info(`当前会话：${ctx.conversationName || "未命名"}`),
            });
        }
    }

    (window as any)[PLUGIN_CODE] = MyPlugin;
})();
