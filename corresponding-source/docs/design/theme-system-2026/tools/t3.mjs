// Neutral Pro surfaces with the Pomodoro Rose Crimson accent. The light theme
// uses a deep rose with white text, a charcoal nav pill and calm stage colours. Ivory & Ink and
// Ink Night remain in the main library as optional editorial themes.
export const T3_THEMES = [
  {
    id:'t3-light',name:'Neutral Pro Light',mode:'light',isDefault:true,pairsWith:'t3-dark',family:'Neutral',
    canvas:'#F5F6F8',sunken:'#ECEEF2',base:'#FFFFFF',raised:'#FFFFFF',border:'#DCE0E8',
    text:'#111318',text2:'#4B5563',accent:'#BE123C',onAccent:'#FFFFFF',mark:'#BE123C',
    focus:'#BE123C',recall:'#392C67',rest:'#2E6A8A',overtime:'#A97D3A',
    illu:{line:'#111318',wash:'#F5F6F8',highlight:'#BE123C'},
    nav:{bg:'#ECEEF2',active:'#181A20'},chart:{shift:0,chroma:0.12}
  },
  {
    id:'t3-dark',name:'Neutral Pro Dark',mode:'dark',isDefault:true,pairsWith:'t3-light',family:'Neutral',
    canvas:'#0E1015',sunken:'#080A0F',base:'#181C24',raised:'#202530',border:'#2A303D',
    text:'#F3F5F8',text2:'#9BA3B4',accent:'#F43F5E',onAccent:'#000000',mark:'#FB7185',
    focus:'#F43F5E',recall:'#A78BFA',rest:'#34D399',overtime:'#FBBF24',
    illu:{line:'#F3F5F8',wash:'#181C24',highlight:'#FB7185'},
    nav:{bg:'#13161D',active:'#F43F5E'},chart:{shift:0,chroma:0.12}
  }
]
