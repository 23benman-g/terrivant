// Inline styles keep both messages readable when clients remove the media query.
export const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const font = 'font-family:Helvetica Neue,Arial,sans-serif;'
export const table = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse;width:100%">'
export const small = font+'font-size:12px;line-height:18px;letter-spacing:1.25px;font-weight:700;text-transform:uppercase;color:#246d71;'

export function mailHeader({site,title,preview,date,label,heading}){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="x-apple-disable-message-reformatting"><title>'+escape(title)+'</title>'+
    '<style>@media only screen and (max-width:530px){.side{padding-left:19px!important;padding-right:19px!important}.type,.due{display:block!important;text-align:left!important;width:100%!important}.due{padding-top:7px!important}.logo{width:139px!important;height:auto!important}.heading{font-size:30px!important;line-height:36px!important}.outer{padding:0!important}.stats{padding-left:6px!important;padding-right:6px!important}}</style></head>'+
    '<body style="margin:0;padding:0;background:#f2f7f7;'+font+'color:#183f42">'+
    '<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">'+escape(preview)+'</div>'+
    table+'<tr><td class="outer" align="center" style="padding:22px 0;background-color:#f2f7f7">'+
    '<!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->'+
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:640px;border-top:4px solid #5ab8bc;border-collapse:collapse;background-color:#ffffff;text-align:left;table-layout:fixed">'+
    '<tr><td class="side" style="padding:23px 34px">'+table+'<tr><td><img class="logo" src="'+escape(new URL('/assets/mail-logo.png?v=coastal2',site).href)+'" height="32" width="163" alt="Terrivant" style="display:block;border:0;width:163px;height:auto;'+font+'font-size:23px;color:#287c80"></td>'+
    '<td align="right" style="'+font+'font-size:14px;line-height:20px;color:#526669">'+escape(date)+'</td></tr></table></td></tr>'+
    '<tr><td class="side" bgcolor="#e8f6f5" style="padding:24px 34px 21px;background-color:#e8f6f5;overflow-wrap:anywhere">'+
    '<div style="'+small+'">'+escape(label).replace(' · ',' &nbsp;·&nbsp; ')+'</div>'+
    '<h1 class="heading" style="'+font+'font-size:36px;line-height:43px;font-weight:400;letter-spacing:-1px;color:#183f42;margin:6px 0 0">'+escape(heading)+'</h1></td></tr>'
}

export function mailButton(url,label){
  return '<a href="'+escape(url)+'" style="'+font+'display:block;padding:15px 12px;background-color:#205c60;text-decoration:none;text-align:center;border-radius:4px;color:#ffffff;font-weight:600;line-height:21px;font-size:16px">'+escape(label)+'</a>'
}

export const mailEnd='</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>'
