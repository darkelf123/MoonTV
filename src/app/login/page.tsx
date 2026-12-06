import LoginForm, { LoginFormProps } from './LoginForm';

// Server Component：NEXT_PUBLIC_STORAGE_TYPE 在构建期即已内联，
// 服务端可直接读取，从而在 SSR 阶段就渲染出正确的登录表单结构
// （不再依赖客户端 chunk 加载完成后才补上用户名输入框）。
export default function LoginPage() {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  const props: LoginFormProps = {
    shouldAskUsername: Boolean(storageType) && storageType !== 'localstorage',
    // 服务端直接计算, 让 SSR 首屏就能渲染出「注册」按钮。
    // (原先放在 LoginForm 的 useEffect 里, 必须等全部 chunk 加载完成才生效,
    //  慢网络下用户会长时间看不到注册按钮。)
    enableRegister: process.env.ENABLE_REGISTER !== 'false',
  };

  return <LoginForm {...props} />;
}
