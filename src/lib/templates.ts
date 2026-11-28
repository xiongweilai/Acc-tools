export interface SoftwareTemplate {
  name: string
  category: string
  homepage: string
  registerUrl: string
  intro: string
  securityNote: string
  steps: string[]
}

/** 官方模板库：只提供信息与引导，不代替用户注册 */
export const TEMPLATES: SoftwareTemplate[] = [
  {
    name: 'Google',
    category: '邮箱 / 账户',
    homepage: 'https://www.google.com',
    registerUrl: 'https://accounts.google.com/signup',
    intro: 'Gmail 与 Google 全家桶账号，注册后请务必开启两步验证。',
    securityNote: '开启两步验证；保存好恢复码；辅助邮箱不要使用同一家服务商。',
    steps: ['准备一个可用的备用邮箱', '填写姓名与生日', '验证手机号', '开启两步验证并保存恢复码']
  },
  {
    name: 'Apple',
    category: '账户',
    homepage: 'https://www.apple.com',
    registerUrl: 'https://appleid.apple.com/account',
    intro: 'Apple ID，关联 iCloud 与 App Store 购买记录。',
    securityNote: '开启双重认证；记牢救援邮箱；不要与他人共享 Apple ID。',
    steps: ['准备常用邮箱作为 Apple ID', '设置强密码', '开启双重认证', '记录救援邮箱']
  },
  {
    name: 'GitHub',
    category: '开发',
    homepage: 'https://github.com',
    registerUrl: 'https://github.com/signup',
    intro: '代码托管与协作平台，账号安全直接关系到仓库与 CI。',
    securityNote: '开启 2FA；保存恢复码；定期检查 Personal Access Token。',
    steps: ['注册用户名与邮箱', '验证邮箱', '开启 2FA', '生成并妥善保存恢复码']
  },
  {
    name: '微信',
    category: '社交',
    homepage: 'https://weixin.qq.com',
    registerUrl: 'https://weixin.qq.com',
    intro: '移动端注册，依赖手机号，建议同时绑定安全邮箱。',
    securityNote: '开启账号保护；不要使用同一手机号注册过多账号。',
    steps: ['使用手机号注册', '设置独立密码', '绑定安全邮箱', '开启登录保护']
  },
  {
    name: 'QQ',
    category: '社交',
    homepage: 'https://im.qq.com',
    registerUrl: 'https://im.qq.com',
    intro: '长期使用的 QQ 号往往绑定了大量第三方服务。',
    securityNote: '开启设备锁；定期检查授权登录的第三方应用。',
    steps: ['使用手机号注册', '设置密保', '开启设备锁', '检查第三方授权']
  },
  {
    name: '淘宝',
    category: '购物',
    homepage: 'https://www.taobao.com',
    registerUrl: 'https://www.taobao.com',
    intro: '电商账号，关联支付与收货地址。',
    securityNote: '开启登录保护；不要与他人共享账号。',
    steps: ['手机号注册', '设置密码', '绑定支付宝', '开启登录保护']
  }
]
