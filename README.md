# Calculadora de carga

App para iPhone e iPad que divide a área em voos e monta a receita de cada voo. Abre e funciona sem internet.

- Telas: Cálculo, Produtos, Receita e Histórico. No iPad, Cálculo e Produtos ficam lado a lado.
- As contas e o texto do WhatsApp ficam em `contas.js`; a tela, em `app.js`.
- `leitor.js` entende o texto digitado ou colado e faz a cópia de segurança. O que for ambíguo fica marcado, nunca é adivinhado.
- `documento.js` lê receituário ou ordem de serviço em PDF, print ou foto, dentro do aparelho. Cada dose é conferida com a conta do próprio documento (dose x área = quantidade); o que não fecha pede conferência. Dose escrita à mão não é lida.
- `leitura/` tem os leitores (uns 7 MB), baixados uma vez e guardados à parte. Trocou algum, mude o nome da gaveta `leitura-1`.
- `sw.js` guarda o app no aparelho. **Mudou qualquer arquivo do app, suba o número de `VERSAO`**, senão os aparelhos continuam na versão antiga.

## Dados

Listas e histórico ficam só no aparelho (`localStorage`). O app não envia nada pela rede, e iPhone e iPad não se falam.
Apagar o ícone do app ou limpar os dados do site apaga listas e histórico. A cópia de segurança (Histórico > Cópia de segurança) é um arquivo que recupera tudo ou leva ao outro aparelho.
Nunca colocar fazenda, OS ou produto de cliente dentro do código.

## Licenças

Leitores: pdf.js 6.5.438, tesseract.js 7.0.0 e tesseract.js-core 7.0.0 (Apache 2.0, texto em `leitura/`); dados do português de @tesseract.js-data/por 1.0.0 (MIT).

Fontes: B612 e DSEG, ambas SIL OFL 1.1 (textos em `fontes/`).
