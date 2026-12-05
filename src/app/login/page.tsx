import LoginForm, { LoginFormProps } from './LoginForm';

// Server Component：NEXT_PUBLIC_STORAGE_TYPE 在构建期即已内联，
// 服务端可直接读取，从而在 SSR 阶段就渲染出正确的登录表单结构
// （不再依赖客户端 chunk 加载完成后才补上用户名输入框）。
export default function LoginPage() {
  const storageType = process.env.NEXT_PUBLIC_STORAGE_TYPE || 'localstorage';
  const props: LoginFormProps = {
    shouldAskUsername: Boolean(storageType) && storageType !== 'localstorage',
  };

  return <LoginForm {...props} />;
}
