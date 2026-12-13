import { MY_AVATAR_ID, useAvatarsStore } from '../../stores/avatars'
import { characterAvatar, groupAvatarSrcs, MY_AVATAR } from './avatar'

type Person = { id: string; isNarrator: boolean; colorIndex: number }

/**
 * 画头像的地方都用这个：换过就用换的图，没换过用程序画的（avatar.ts）。第一次用时读一遍换过的头像。
 */
export function useAvatarSrc() {
  const avatars = useAvatarsStore()
  void avatars.ensure()
  const of = (c: Person): string => avatars.url(c.id) ?? characterAvatar(c)
  const me = (): string => avatars.url(MY_AVATAR_ID) ?? MY_AVATAR
  return {
    /** 人物或小助手 */
    of,
    /** 你自己 */
    me,
    /** 群头像九宫格：你、然后是成员 */
    group: (members: Person[]): string[] => groupAvatarSrcs(members, me(), of),
  }
}
