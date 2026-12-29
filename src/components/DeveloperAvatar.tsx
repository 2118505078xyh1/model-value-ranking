interface AvatarModel {
  developerGlyph: string;
  developerColor: string;
  name: string;
}

interface DeveloperAvatarProps {
  model: AvatarModel;
  size?: 'sm' | 'md' | 'lg';
}

/** 用开发商主题色 + 字母字标代替官方 Logo，避免外链图片与商标问题 */
export function DeveloperAvatar({ model, size = 'md' }: DeveloperAvatarProps) {
  const glyph = model.developerGlyph || model.name.slice(0, 2).toUpperCase();
  return (
    <span
      className={`dev-avatar dev-avatar-${size}`}
      style={{
        backgroundColor: `${model.developerColor}1f`,
        borderColor: `${model.developerColor}55`,
        color: model.developerColor,
      }}
      aria-hidden="true"
    >
      <span>{glyph}</span>
    </span>
  );
}
